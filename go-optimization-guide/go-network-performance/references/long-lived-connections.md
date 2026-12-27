# Memory management and leak prevention in long-lived connections

Source: `docs/02-networking/long-lived-connections.md`.

Long-lived connections (WebSockets, TCP streams, gRPC streams) accumulate risk: one missing deadline, buffer retention or leaked goroutine per connection multiplies by 10,000 connections. These leaks evade unit tests/staging and surface under sustained load.

## When this applies

- The service holds connections for a long time (minutes–hours) or streams continuously: WebSockets, SSE, TCP streams, message consumers, proxies, pub/sub fan-out.
- Symptoms: RSS/heap growing with connection lifetime, goroutine count creeping, retained heap attributed to connection handlers/buffers, slow clients stalling others.
- For short request/response connections, the same ownership rules apply but the leak window is smaller; still audit deadlines and body handling.

## Leak patterns to look for

### 1. Goroutine leaks

Handlers that block forever keep stacks and referenced heap alive:

```go
func handleWS(conn *websocket.Conn) {
    for {
        _, message, err := conn.ReadMessage()
        if err != nil { break }
        process(message)
    }
}
```

If `ReadMessage()` blocks indefinitely after a network interruption, or `process` spawns goroutines without cancellation, the handler goroutine (and everything it references) can hang forever. Multiplied by 10,000 connections this exhausts memory/goroutines.

- **Fix:** read/write deadlines (`SetReadDeadline` before reads, `SetWriteDeadline` before writes); context cancellation that closes the connection; ensure any spawned goroutines select on `ctx.Done()` and are waited for; set bounded queues between reader/processor/writer.
- **Verify:** goroutine profile `?debug=2`, `goleak` in tests that simulate disconnects/stalls.

### 2. Buffer and channel accumulation

`sync.Pool` + I/O is safe only if you copy the active bytes before handing a slice to code that may retain it:

```go
var bufferPool = sync.Pool{New: func() any { return make([]byte, 4096) }}

func handle(conn net.Conn) {
    buf := bufferPool.Get().([]byte)
    defer bufferPool.Put(buf)

    for {
        n, err := conn.Read(buf)
        if err != nil { return }

        // Safe only if process does not retain the slice beyond this iteration:
        // go process(buf[:n])  // BAD if process stores it or runs async

        data := make([]byte, n) // copy exact bytes out
        copy(data, buf[:n])
        go process(data)
    }
}
```

`data := buf[:n]` looks small but still points to the original 4 KB backing array. If retained in a log queue/cache/channel, the entire array stays alive; across thousands of connections this can hold hundreds of MB. **Always create a new slice with just the required length before handing off to anything that might retain it** — copying seems inefficient but releases the large buffer.

Also: buffered channels accumulating data when consumers are slow; bound queues (`resilience.md`) and monitor depth.

## Enforce read/write deadlines

Network I/O without deadlines has unbounded wait time. Set a deadline before every operation; on timeout, clean up and return.

```go
const timeout = 30 * time.Second

func handle(conn net.Conn) {
    defer conn.Close()
    buffer := make([]byte, 4096) // size depends on protocol/usage

    for {
        conn.SetReadDeadline(time.Now().Add(timeout))
        n, err := conn.Read(buffer)
        if err != nil {
            if ne, ok := err.(net.Error); ok && ne.Timeout() {
                return // idle timeout
            }
            return
        }

        conn.SetWriteDeadline(time.Now().Add(timeout))
        if _, err := conn.Write(buffer[:n]); err != nil {
            return
        }
    }
}
```

**Context-based cancellation** for coordinated shutdown across goroutines/resources:

```go
func handle(ctx context.Context, conn net.Conn) {
    defer conn.Close()
    ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
    defer cancel()

    done := make(chan struct{})
    go func() {
        select {
        case <-ctx.Done():
            conn.Close() // unblock reads/writes
        case <-done:
        }
    }()
    defer close(done)
    // read/write loop ...
}
```

Go 1.21+ alternative (skill note): `stop := context.AfterFunc(ctx, func() { conn.Close() }); defer stop()` avoids the watcher goroutine.

## Managing backpressure (slow consumers)

When input arrives faster than it can be processed/sent downstream, bound it rather than accumulating memory.

- **Rate limiting / queuing (token bucket)** — per connection or global, to match downstream capacity; `Acquire()` blocks when tokens exhausted, applying backpressure. (Or `golang.org/x/time/rate` — skill note; the guide shows a channel-based token bucket.)

  ```go
  type RateLimiter struct{ tokens chan struct{} }

  func NewRateLimiter(rate int) *RateLimiter {
      rl := &RateLimiter{tokens: make(chan struct{}, rate)}
      for i := 0; i < rate; i++ { rl.tokens <- struct{}{} }
      go func() {
          ticker := time.NewTicker(time.Second)
          for range ticker.C {
              select {
              case rl.tokens <- struct{}{}:
              default:
              }
          }
      }()
      return rl
  }
  func (rl *RateLimiter) Acquire() { <-rl.tokens }
  ```

  **Note (skill note):** the guide's limiter ticker goroutine runs forever and has no stop; for per-connection limiters that is a goroutine leak — stop the ticker on close or use one shared limiter.

- **Flow control via TCP** — flush small frames (`bufio.Writer.Flush()` after each framed write) and let the TCP stack block writers when the peer is slow, instead of buffering unbounded user-space queues:

  ```go
  type framedConn struct { net.Conn; mw *bufio.Writer }
  func (f *framedConn) WriteFrame(data []byte) error {
      if err := binary.Write(f.mw, binary.BigEndian, uint32(len(data))); err != nil { return err }
      if _, err := f.mw.Write(data); err != nil { return err }
      return f.mw.Flush()
  }
  ```

  **Guide's trade-off warning:** relying on TCP flow control is simple and keeps user-space memory low, but flushing small buffers aggressively sends many small TCP segments (more syscalls, CPU per byte, fragmentation); over high-latency/high-throughput links it can underutilize the congestion window and cap throughput well below link capacity. TCP flow control is per-socket and has no application context: a slow-reading client can block `Write` indefinitely, holding goroutines; in fan-out (broadcast to many WebSocket clients) one slow recipient can back up others unless you add timeouts, bounded per-client queues, or selective message drops. At scale combine TCP backpressure with bounded user-space queues, write timeouts, and drop policies to keep latency/memory predictable.

## Verify with tools

- **Heap profile** (`inuse_space`): `go-perf-workflow/scripts/pprof-capture.sh heap http://localhost:6060` — find what is still retained (handlers, pooled buffers, queues). Compare before/after a soak test with slow clients. `alloc_space` for churn.
- **Goroutine profile** `?debug=2` — look for blocked `Read`/`Write`/channel ops growing over time; `goleak` in tests.
- **Execution trace** (`go tool trace`) under long-lived load — blocking, scheduler, GC.
- Load test with slow readers (`tcpkali`, custom client that stops reading) and verify write deadlines/queue bounds work; `go test -race` for closures/copy paths.
- Metrics: active connections, goroutines, heap in-use, queue depth, read/write timeouts, dropped messages.

## Caveats / pitfalls

- **Caveat (skill note):** `SetDeadline` is absolute time; reset it before each operation (or use `SetReadDeadline`/`SetWriteDeadline` separately). A single deadline set once at connection start will eventually expire the whole connection.
- **Caveat (skill note):** closing a connection from a cancellation goroutine while another goroutine writes is safe for `net.Conn` (Close unblocks I/O) but make sure your code handles errors from the unblocked call cleanly and doesn't double-close.
- **Caveat (skill note):** copy-out is the safe fix when slices cross goroutines/queues; if the consumer is synchronous and finishes before the next Read, zero-copy `buf[:n]` is fine and faster. Decide by ownership window; `-race`/tests won't always catch stale-buffer reuse.
- **Caveat (skill note):** `context.WithTimeout` per operation vs per connection: choose per-operation deadlines for idle detection and a connection/context-level deadline for overall lifetime.
- Every ticker (`time.NewTicker`) and limiter goroutine must be stopped/cleaned up on connection close; otherwise each connection leaks timers/goroutines.

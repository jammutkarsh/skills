# Managing 10K+ concurrent connections and scheduler tuning

Sources: `docs/02-networking/10k-connections.md`, `docs/02-networking/a-bit-more-tuning.md`, `docs/02-networking/networking-internals.md`.

## How Go handles many connections (why goroutine-per-connection works)

- Goroutines are user-space M:N scheduled: many goroutines on a bounded number of OS threads (M) via logical processors (P), with as many Ps as `GOMAXPROCS`. Goroutine stacks start small (a few KB).
- `conn.Read` *looks* blocking but the runtime's **netpoller** (epoll on Linux, kqueue on macOS/BSD, IOCP on Windows) parks the goroutine and frees the OS thread when the fd isn't ready; it wakes the goroutine when readiness arrives.
- `net.Listen`/`Accept`/`Read`/`Write` go through non-blocking sockets + `runtime_pollWait`; `SetReadDeadline` uses the poller to avoid indefinite blocking.
- Edge-triggered notifications: the runtime drains sockets on wakeup; you don't need to manage epoll, but you must actually read/write in loops and handle deadlines.
- This scales as long as you: raise `ulimit -n`, avoid shared-state contention, tune `GOMAXPROCS` for the workload.

## When the 10K advice applies (the guide's own scoping)

- Practical target: **10K–20K stable connections** is already demanding in real deployments; 100K+ runs into hard limits: `ulimit -n` (e.g. AWS Fargate hard nofile 65,535; many Linux distros default soft 1024/hard 65535), ephemeral ports, TCP stack settings, workload character. Cloud/platform differences matter; macOS lacks many Linux knob equivalents.
- Goroutines are cheap but **not free**: a mostly-idle goroutine blocked on I/O is cheap; goroutines that allocate per request/message, spin in loops, or contend on channels/mutexes get expensive fast (GC pressure + scheduler thrashing).

## When to use what

| Need | Pattern |
|---|---|
| Accepting connections | Accept loop → handler goroutine (works when handlers mostly block on I/O) |
| Unbounded connection attempts | **Cap concurrency**: buffered-channel semaphore (`connLimiter := make(chan struct{}, 10000)`), acquire before spawning, release on close; or `errgroup.SetLimit` / `semaphore.Weighted` (guide notes `errgroup` is the realistic production tool) |
| Connections must be cleaned up | Read/write **deadlines** on every operation + heartbeat ticker; close on error/timeout |
| Write side blocking at high connection counts | **Buffered writes** (`bufio.Writer`) with periodic/coalesced flush instead of one write+flush per message |
| Memory churn per connection | `sync.Pool` for 4 KB buffers, reset/ownership rules; fewer per-request allocations |
| Overload conditions | Passive/active load shedding, backpressure (`resilience.md`) |
| Long-lived connections | Deadlines, bounded queues, leak patterns (`long-lived-connections.md`) |

## Connection lifecycle at scale

- **Set deadlines before every read/write**: `conn.SetReadDeadline(time.Now().Add(10*time.Second))` then read; `SetWriteDeadline` before writes. Idle connections without deadlines tie up goroutines/memory forever and hide dead peers.
- **Heartbeats**: `ticker := time.NewTicker(5*time.Second); defer ticker.Stop()`; on tick, set write deadline and send a ping; failures close the connection. Detects dead peers without waiting for OS timeouts. The guide's production example: slow client responses left goroutines blocked in reads until deadlines + health checks were added; resource usage then stayed flat.
- **Cap accepted connections before spawning**; release the slot in the handler's `defer`. Don't spawn first and check later.
- **Pool buffers** but return them only after the goroutine using them is done; copy bytes if handing a slice to async work (see `long-lived-connections.md`).
- **Avoid tight polling loops**: block naturally on `select` channels/`ctx.Done()`.

## OS-level preparation (only when you're actually hitting these ceilings)

On Linux:

```bash
ulimit -n 200000                       # open file descriptors (soft/hard limits; containers may cap this)
sysctl -w net.core.somaxconn=65535     # accept backlog for listening sockets
sysctl -w net.ipv4.ip_local_port_range="10000 65535"  # ephemeral ports for outbound connections
sysctl -w net.ipv4.tcp_tw_reuse=1      # reuse TIME_WAIT sockets for new outgoing connections
sysctl -w net.ipv4.tcp_fin_timeout=15  # shorter FIN_WAIT2
```

Read what each does in the guide: small `somaxconn` drops connections when many clients connect at once; narrow ephemeral port range exhausts outbound connections; `tcp_tw_reuse` reduces socket exhaustion for short-lived TCP; `tcp_fin_timeout` speeds resource reclamation. Tune socket options via `net.ListenConfig.Control` when needed (`sockets-dns-tls.md`). These are Linux examples; confirm your kernel/container allows them.

## Buffered writes at 10K scale (the guide's biggest measured win)

Baseline line-echo server at 10,000 connections spent 23% of traced time in `fd.Read` and **75% in `fd.Write`** — write-side backpressure. Wrapping writes in a `bufio.Writer` and flushing every 10 lines (instead of per line) changed the picture completely. Do not copy that counter: it leaves the last lines unflushed on return and stalls clients that wait for each reply. Flush like this:

```go
reader := bufio.NewReader(conn)
writer := bufio.NewWriter(conn)

for {
    line, err := reader.ReadString('\n')
    if err != nil { return }
    if _, err := writer.WriteString(line); err != nil { return }
    // Flush only when no complete line is already waiting: pipelined input is
    // batched, and a client waiting for each reply is not stalled.
    pending, _ := reader.Peek(reader.Buffered())
    if bytes.IndexByte(pending, '\n') < 0 {
        if err := writer.Flush(); err != nil { return }
    }
}
```

The guide's numbers, measured with flush-every-10, not the loop above (AWS `c5.2xlarge` 8 CPU / 16 GiB, `tcpkali -c 10000 --connect-rate=2000 --duration=60s`):

| Configuration | Data sent (60 s) | Data received (60 s) | Aggregate ↓ / ↑ | Notable |
|---|---|---|---|---|
| Baseline 10K, unbuffered | 2.4 MiB | 210.3 MiB | 29.40 / 0.33 Mbps | severe write backpressure (`fd.Write` 75%) |
| 10K buffered connections | 1369.1 MiB | 1661.4 MiB | 232.28 / 191.41 Mbps | balanced I/O; > order-of-magnitude throughput |
| 30K buffered connections | 2580.3 MiB | 1250.9 MiB | 174.89 / 360.75 Mbps | stable at 30K, per-conn bandwidth lower |
| 30K buffered + SHA256 per line | 1068.3 MiB | 799.3 MiB | 111.74 / 149.35 Mbps | CPU-bound work cuts throughput; GC + systemstack_switch |

Caveats: buffering adds per-message latency; don't buffer when each message must go out immediately; flush before the handler returns; keep one `bufio.Writer` per connection (not shared). Trace with `runtime/trace` + `go tool trace` to verify `fd.Read`/`fd.Write` balance before/after.

## Garbage collection / memory at high connection counts

- Per-connection memory + GC pressure grow with connection count; pool buffers and minimize per-request allocations.
- The guide's 10K article mentions tuning GC (e.g. `GOGC=50` or `debug.SetGCPercent(50)`) to control memory growth at the cost of more frequent collections. **Caveat (skill note):** the GC article says profile first and leave GOGC alone unless measured; for memory ceilings prefer `GOMEMLIMIT` with headroom (`go-memory-efficiency/references/gc-tuning.md`). Never copy GOGC values between workloads without evidence.

## Scheduler and runtime tuning

- **`GOMAXPROCS`** = max Ps (threads simultaneously executing Go code); defaults to logical CPU count. Raising it helps CPU-bound work only until contention sets in; beyond the sweet spot it adds context switches, cache thrashing and contention in shared structures (GC work queues, scheduler run queues) → worse latency. Treat as a measured knob, not a default.
  - **Caveat (skill note):** Go 1.25+ makes the default GOMAXPROCS aware of cgroup CPU limits; if you explicitly set `GOMAXPROCS` you may override that. Verify behavior on your Go version before hard-coding.
- **Use scheduler traces to diagnose**: `GODEBUG=schedtrace=1000,scheddetail=1` prints `gomaxprocs`, `idleprocs`, `threads`, `spinningthreads`, `needspinning`, `idlethreads`, `runqueue`, `gcwaiting`, per-P (`schedtick`, `syscalltick`, `runqsize`, `timerslen`) and per-M lines. `bash <skill-dir>/../go-concurrency-efficiency/scripts/sched-trace.sh <cmd>` wraps it (also in `go-concurrency-efficiency`).
- **`runtime.LockOSThread` and CPU affinity (`taskset`, `sched_setaffinity`)**: benchmarks consistently show minimal payoff for typical server/CPU-bound workloads; Go's scheduler handles placement well. They only make sense in ultra-low-latency/real-time systems with isolated cores, tightly controlled bare-metal environments, or NUMA/microsecond jitter constraints. On shared cloud VMs (noisy neighbors, virtualized cores) pinning rarely helps and can hurt. If you try it: validate with scheduler traces + benchmarks; never add it as cargo cult.

## Verify with tools

- Load generators: `tcpkali` for raw TCP connection counts/bursts (`-c 30000 --connect-rate=5000`), vegeta/wrk/k6 for HTTP (`bash <skill-dir>/scripts/loadtest.sh`).
- `go tool trace` for blocking/scheduler/syscall view; pprof (CPU/heap/goroutine/block/mutex) under load.
- `bash <skill-dir>/../go-concurrency-efficiency/scripts/sched-trace.sh` / `GODEBUG=schedtrace=1000,scheddetail=1`.
- Monitor `ulimit -n`, `ss -s`, `/proc/sys/net/*`, memory/RSS, fd count in production.
- Goroutine leak tests with `goleak`; `-race` for handler/limiter code.

## Caveats / pitfalls

- Numbers above are from a specific EC2 instance and synthetic echo/hash workloads; they show directions (buffering matters, CPU work drops throughput), not guaranteed values.
- Buffered writes + flush interval is a latency/throughput trade-off: for request-response protocols with one message each, flush immediately at the end of the response; batch only when messages stream continuously.
- The `connLimiter` semaphore example acquires *after* Accept and before `go` — if Accept runs in a tight loop while all slots are full, the accept loop blocks, so new connections queue in the kernel backlog (desired backpressure) or get dropped when `somaxconn` is hit; that's better than unbounded goroutines, but handle Accept errors and shutdown cleanly.
- `GOMAXPROCS` behaviour is Go-version-sensitive; re-measure after upgrading.
- Don't add heartbeat tickers per connection at massive counts without measuring timer overhead; size intervals sensibly (guide example uses 5–10 s).

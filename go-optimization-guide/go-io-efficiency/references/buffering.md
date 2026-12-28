# Efficient buffering (`bufio`)

Source: `docs/01-common-patterns/buffered-io.md`; benchmark: `docs/01-common-patterns/src/buffered-io_test.go`.

Every unbuffered read/write can be a syscall: switching to kernel mode, possible context switches, I/O buffering, queueing. Doing that thousands of times per second is slow. Buffering batches small reads/writes into larger chunks, cutting how often you cross the user/kernel boundary.

## When to buffer (from the guide)

Use buffering when:

- **Performing frequent, small-sized I/O operations.** Buffering groups small writes or reads into larger batches, reducing per-operation overhead.
- **Reducing syscall overhead is crucial.** Fewer syscalls mean lower context-switching costs and better performance, especially in I/O-heavy applications.
- **High throughput is more important than minimal latency.** Buffered I/O can increase total data processed per second even if it introduces slight delivery delays.

## When to avoid buffering (from the guide)

Avoid buffering when:

- **Immediate data availability and low latency are critical.** Buffers introduce delays by design, which can be unacceptable in real-time or interactive systems.
- **Buffering excessively might lead to uncontrolled memory usage.** Without limits or proper flushing, buffers can grow large and pressure system memory.

**Decision check:** loop of many small writes/reads where the end result matters more than when each byte lands → buffer. Interactive/real-time single-message delivery, logs that must survive a crash immediately, or unbounded producer speed with no flush policy → don't buffer (or flush per message / bound the buffer).

## How

```go
// Before: one syscall per Write — 10,000 line writes ≈ 10,000 syscalls.
f, err := os.Create("output.txt")
if err != nil { return err }
for i := 0; i < 10000; i++ {
    if _, err := f.Write([]byte("line\n")); err != nil { return err }
}

// After: bufio.Writer accumulates until its buffer fills or Flush is called.
f, err := os.Create("output.txt")
if err != nil { return err }
buf := bufio.NewWriter(f)
for i := 0; i < 10000; i++ {
    if _, err := buf.WriteString("line\n"); err != nil { return err }
}
if err := buf.Flush(); err != nil { return err } // must flush
if err := f.Close(); err != nil { return err }
```

### Rules and sizing

- **`bufio.Writer` does not automatically flush when closed/GC'd.** If you forget `Flush()`, unwritten data in the buffer is lost. Always `Flush()` before closing/returning — especially when the total written is smaller than buffer capacity. Check the `Flush()` error (that's where deferred write errors surface).
- **Default buffer size is 4096 bytes (4 KB)** — matches common filesystem block and memory page size; minimizes page faults, aligns with kernel read-ahead and disk I/O.
- **Larger buffers** (`bufio.NewWriterSize(f, 16*1024)`, `bufio.NewReaderSize(f, 32*1024)`) further reduce syscalls for high-throughput streaming/large logs. **Smaller buffers** flush more often, which can suit latency-critical interactive use.
- **Buffer size is not something to guess — measure.** Ideal size depends on SSD vs HDD, filesystem writeback, CPU cache and competing workload. Profile/benchmark and pick where gains level off.
- **Reading:** wrap in `bufio.Reader` (or `bufio.Scanner` for lines, with its token-size limits in mind). For framed protocols, `Peek` lets you inspect a header without consuming it or triggering extra reads (`reader.Peek(8)`), avoiding fragmented reads/extra syscalls.
- **Pool `bufio.Reader`/`bufio.Writer` per connection** when many connections are created/churned: `sync.Pool` of readers with `r.Reset(conn)` reduces allocation/GC pressure (guide's efficient-net-use article). Return them only after the connection is done and flushed.
- **Streams:** `io.CopyBuffer(dst, src, reusedBuf)` reuses your buffer instead of allocating; `io.Copy` uses a built-in buffer per call.
- **Durability:** buffered file writes are lost on crash before flush; if data must be durable at a boundary, flush (and `Sync` if required) before acknowledging.

## Verify with tools

- Demo benchmark on this machine: `bash <skill-dir>/scripts/io-bench.sh` (or `-benchtime=1x` for a quick run) — compares unbuffered vs buffered file writes and unbatched vs batched writes.
- In a real package: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b 'Buffered|NotBuffered' ./...` (from `go-perf-workflow`) and compare with `benchstat`.
- Syscall count: `strace -c -f <binary>` on Linux (macOS: `fs_usage`/Instruments, or use `go tool trace` + pprof syscall time); pprof CPU profile showing `syscall.syscall`/`bufio.Writer.Flush`.
- `go tool trace` shows blocking in `fd.Read`/`fd.Write` at scale.
- Verify `Flush()` error paths and that output is complete after every early return.

## Evidence from the guide

Writing 10,000 lines to a file, direct `Write` vs `bufio.Writer` (`BenchmarkWriteNotBuffered` vs `BenchmarkWriteBuffered`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| WriteNotBuffered | 23,672,792 | 53,773 | 10,007 |
| WriteBuffered | 379,703 | 70,127 | 10,008 |

~62× faster per operation; allocations were dominated by the benchmark's own per-line slices (both ~10k), while syscall overhead dominated the time. The guide notes buffered I/O often gives up to an order-of-magnitude improvement, more for bursty/structured I/O.

## Caveats / pitfalls

- **Caveat (skill note):** `defer buf.Flush()` ignores the flush error. Prefer explicit `if err := buf.Flush(); err != nil` before closing; if using `defer`, at least don't silently drop errors on the success path.
- **Caveat (skill note):** wrapping a `bufio.Writer` around an already-buffered writer (e.g. another bufio.Writer, or `http.ResponseWriter` which has internal buffering) double-buffers and delays delivery; flush at each logical message.
- **Caveat (skill note):** `bufio.Writer` is not safe for concurrent use; guard with a mutex or give each goroutine/connection its own writer.
- **Caveat (skill note):** a pooled `bufio.Writer` can retain a pointer to a closed connection/buffer; `Reset(nil)` or reset on release if that keeps memory alive.
- For `bufio.Scanner`, the default max token is 64 KB — long lines fail with `bufio.ErrTooLong`; use `Scanner.Buffer` or `bufio.Reader.ReadString` for larger lines.

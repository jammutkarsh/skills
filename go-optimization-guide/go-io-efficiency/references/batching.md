# Batching operations

Source: `docs/01-common-patterns/batching-ops.md`; benchmark: `docs/01-common-patterns/src/batching-ops_test.go`.

Grouping per-item work into batches cuts the fixed cost paid per call — syscall, network round trip, lock/context switch, DB commit, per-call allocation. The guide's benchmarks show the win is largest for I/O and CPU-intensive hashing, and that even when time barely changes, allocations drop dramatically.

## When to use batching (from the guide)

Use batching when:

- **Individual operations are expensive** (e.g. I/O, RPC, DB writes). Grouping multiple operations into a single batch reduces the overhead of repeated calls and improves efficiency.
- **The system benefits from reducing the frequency of external interactions.** Fewer external calls ease load on downstream systems and reduce contention or rate-limiting issues.
- **You have some tolerance for per-item latency in favor of higher throughput.** Batching introduces slight delays but can significantly increase overall system throughput.

## When to avoid batching (from the guide)

Avoid batching when:

- **Immediate action is required for each individual input.** Delaying to build a batch may violate time-sensitive requirements.
- **Holding data introduces risk (e.g. crash before flush).** If data must be processed or persisted immediately to avoid loss, batching can be unsafe without safeguards (the guide's warning: use periodic flushes, persistent storage buffers, or recovery mechanisms to mitigate data loss).
- **Predictable latency is more important than throughput.** Batching adds variability in timing, which may not be acceptable with strict latency expectations.

**Decision check:** per-item fixed cost dominates, items can wait a few ms–s, and you can handle failure/loss of an in-flight batch (or have safeguards) → batch by size and time. Single user-facing action whose latency is visible, or data whose loss on crash is unacceptable → don't batch (or add a durable log/flush per item).

## How

A simple generic batcher (from the guide, with production-needed pieces noted):

```go
type Batcher[T any] struct {
    mu     sync.Mutex
    buffer []T
    size   int
    flush  func([]T)
}

func NewBatcher[T any](size int, flush func([]T)) *Batcher[T] {
    return &Batcher[T]{
        buffer: make([]T, 0, size),
        size:   size,
        flush:  flush,
    }
}

func (b *Batcher[T]) Add(item T) {
    b.mu.Lock()
    defer b.mu.Unlock()
    b.buffer = append(b.buffer, item)
    if len(b.buffer) >= b.size {
        b.flushNow()
    }
}

func (b *Batcher[T]) flushNow() { // call with b.mu held
    if len(b.buffer) == 0 {
        return
    }
    batch := b.buffer
    b.buffer = make([]T, 0, b.size) // or copy out if flush retains the slice asynchronously
    b.flush(batch)
}
```

- **Guide's warning:** this batcher assumes `flush()` never calls `Batcher.Add(...)`. Go mutexes are **not recursive**, so re-entering from the flush callback deadlocks. Flush outside the lock if the callback can re-enter.
- **Mutex-based batching is the right default.** Lock-free designs (atomics/concurrent ring buffers) add complexity and are not justified unless you are pushing extreme concurrency or low-latency boundaries — the mutex version offers a good balance of performance and maintainability.
- **Production additions (skill note):** the guide's sketch flushes only by size. A real batcher also needs:
  - **time-based flush** (ticker or `time.AfterFunc`) so a partial batch doesn't wait forever under low traffic;
  - **flush on shutdown** (`Close()`/`Flush()`) so buffered items aren't lost on graceful stop;
  - **error handling** for the flush callback (retry/dead-letter/metrics);
  - **bounded memory**: cap the buffer and drop/block/apply backpressure when full;
  - **copy semantics**: if the flush function stores the slice or processes asynchronously, hand it a copy (or allocate a fresh slice, as above) — never let the next batch overwrite items being processed;
  - **non-reentrant callback**: don't call `Add` from `flush`.
- **Batch size trade-off:** larger batches reduce overhead but increase per-item latency and peak memory, and may hit downstream payload/transaction limits. Measure.
- **For DB/RPC:** use the driver/client bulk API (multi-row INSERT/COPY, batch commits) where available instead of N round trips; keep transaction sizes sane.

## Verify with tools

- Local demo: `bash <skill-dir>/scripts/io-bench.sh` runs the guide-style buffered/unbuffered and batched/unbatched file benchmarks.
- In a real package: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b Batched ./...`; check `ns/op`, `B/op`, `allocs/op` with `benchstat`; use `b.ReportAllocs()`.
- Under load: verify p50/p99 latency doesn't blow up (batching trades latency for throughput) and that a partial batch is flushed within the expected time; kill-test for loss window; check `-race` on the batcher and `goleak` for the ticker goroutine shutdown.

## Evidence from the guide

10,000 items per operation, unbatched vs batched (`BenchmarkUnbatched*` vs `BenchmarkBatched*`):

| Workload | Version | ns/op | B/op | allocs/op |
|---|---|---|---|---|
| In-memory string processing | unbatched | 2,028,492 | 1,279,850 | 10,000 |
| | batched | 2,094,168 | 2,457,603 | 200 |
| File I/O | unbatched | 12,766,433 | 1,280,424 | 10,007 |
| | batched | 993,912 | 2,458,026 | 207 |
| CPU-bound hashing (crypto) | unbatched | 1,232,242 | 2,559,840 | 30,000 |
| | batched | 675,303 | 2,470,406 | 400 |

- **In-memory strings:** ~50× fewer allocations, time marginally slower (join cost) — batching reduces GC pressure even when raw time doesn't improve.
- **File I/O:** ~12.8× faster, far fewer syscalls.
- **Hashing:** ~1.8× faster, allocations 30,000 → 400 (~75× fewer) via better locality/fewer per-call allocations.
- Note batched variants used ~2× bytes/op in these tests (holding batches in memory) — the memory/throughput trade-off is real.

## Caveats / pitfalls

- **Caveat (skill note):** durability is the sharp edge. Buffered items vanish on crash unless the upstream can replay them (queue/WAL) or you accept loss. Never batch user actions without a story for the loss window (ack after flush, not before).
- **Caveat (skill note):** the guide's batcher sketch passes `b.buffer` to `flush` and then re-slices it (`b.buffer[:0]`); if `flush` retains or processes the slice asynchronously, the next `Add`s overwrite it. Allocate a fresh slice or copy for async flushes; if `flush` is synchronous and non-retaining, re-slicing is fine.
- **Caveat (skill note):** holding the mutex while `flush` does I/O serializes all `Add`s behind I/O; consider swapping buffers under lock and flushing outside, or accept the simplicity if throughput is fine (measure contention with mutex profile).
- **Caveat (skill note):** batching adds a queue/goroutine that must be stopped; close carefully so a final flush happens and no goroutine/ticker leaks (check with `goleak`).
- Don't batch everything by reflex: latency-sensitive endpoints, interactive responses, small volumes, or strict per-item error semantics are poor fits (see "When to avoid").

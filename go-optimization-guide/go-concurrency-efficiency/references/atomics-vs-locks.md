# Atomic operations vs mutexes

Source: `docs/01-common-patterns/atomic-ops.md`; `docs/blog/posts/atomic_init.md`; benchmark: `docs/01-common-patterns/src/atomic-ops_test.go`.

`sync/atomic` provides low-level, lock-free memory primitives for counters, flags and simple state transitions. Locks add coordination overhead; under contention atomics can avoid lock queues/context switches. But atomics don't compose: there is no grouping of operations, no rollback, and complexity rises quickly outside their niche.

## When atomics shine vs when mutexes are the right tool

From the guide's "When to Use Atomic Operations vs. Mutexes":

**Atomic operations** are right in simple, high-frequency scenarios — counters, flags, coordination signals — where the cost of a lock would be disproportionate. They avoid lock queues and reduce context switching. Limitations: no grouping of multiple operations, no rollback, increased complexity beyond their niche.

**Mutexes** remain the right tool for managing complex shared state, protecting multi-step critical sections and maintaining invariants. They are easier to reason about and generally safer when logic grows beyond a few lines. "When the job is simple, atomics get out of the way. When the job gets complex, locks keep you safe."

**Decision check:** one word of state, one operation, no invariant tying it to other fields → atomic. Multiple fields/operations must change together (e.g. update pointer and status, append to map and count), rollback needed, or logic spans lines → mutex (or channel/actor), plus consider whether a read-mostly immutable snapshot (`immutable-sharing.md`) removes the contention entirely.

## How (modern Go)

Prefer the **typed atomics added in Go 1.19** (`atomic.Int64`, `atomic.Uint64`, `atomic.Bool`, `atomic.Pointer[T]`, `atomic.Value` for immutable values). The guide's article shows the legacy functions (`atomic.AddInt64`, `atomic.LoadInt32`, `unsafe.Pointer`); those still work but typed atomics are clearer and avoid unsafe pointer conversions. Do not copy atomic values after first use (they embed `noCopy`).

```go
// High-throughput counter
var requests atomic.Int64

func handleRequest() { requests.Add(1) }

// Lock-free flag
var shutdown atomic.Bool

func mainLoop() {
    for !shutdown.Load() { /* do work */ }
}

func stop() { shutdown.Store(true) }
```

### Fast-path gate + lock (reducing lock contention)

An atomic load as a read-only gatekeeper before acquiring a mutex is valid when another goroutine sets the flag and the current goroutine only reads it:

```go
if !enabled.Load() {
    return // fast exit without touching the mutex
}
mu.Lock()
defer mu.Unlock()
// heavy work
```

If the **same goroutine is also responsible for setting the flag**, a load followed by a lock is not safe: another goroutine can interleave between the check and the lock. Use `CompareAndSwap` so exactly one proceeds:

```go
if !started.CompareAndSwap(false, true) {
    return // already in progress or done
}
mu.Lock()
defer mu.Unlock()
// one-time expensive initialization
```

### Lock-free stacks / queues

The guide shows a `CAS` loop pushing nodes onto an `atomic.Pointer[node]` head. These are subtle to get right (ABA, memory reclamation, progress). Prefer a well-tested library or a mutex-protected structure unless you have measured the lock as the bottleneck and can test the lock-free version heavily.

### Once-only initialization

For exactly-once setup prefer `sync.Once` / `sync.OnceValue` (`lazy-init.md`), not a hand-rolled three-state atomic protocol: the guide's own blog post documents the pitfalls (race in the naive flag version; waiters spin forever if the initializer panics). Custom atomic init is only defensible when profiling shows `sync.Once` is a bottleneck and you handle panic/retry/error carefully.

## Memory model

- Go's `sync/atomic` operations are **sequentially consistent** (like C++ `memory_order_seq_cst`): all goroutines observe atomic operations in the same order, with full barriers; reads/writes are not reordered across atomic ops.
- Go does **not** expose acquire/release/relaxed orderings at application level (only internally in the runtime / unsupported `go:linkname` tricks). So you can't fine-tune ordering like C++; this is intentional for safety.
- Atomics only make **that variable's** access atomic. Other fields accessed alongside it are still data races unless protected by a lock, channel, or published safely (e.g. `atomic.Pointer` to an immutable snapshot, or synchronizes-before through atomic/once).

## Verify with tools

- `bash <skill-dir>/scripts/concurrency-check.sh static ./...` → `go vet -atomic` catches common mistakes (e.g. `x = atomic.AddInt64(&x, 1)` "direct assignment to atomic value"), `govet copylocks` catches copied atomics/locks.
- `go test -race -count=1 ./...` — non-negotiable; atomics done wrong show up as races (e.g. non-atomic read of an atomically written variable, `lastOpen` style fields).
- Benchmark under contention: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -p 1,$(nproc 2>/dev/null || sysctl -n hw.ncpu) -b 'Atomic|Mutex' ./...`; parallel benchmarks with `b.RunParallel`.
- Look for **false sharing**: two atomics written by different goroutines on the same cache line can be slower than expected (`go-memory-efficiency/references/struct-alignment.md`).

## Evidence from the guide

Incrementing a shared counter from concurrent goroutines (`BenchmarkAtomicIncrement` vs `BenchmarkMutexIncrement`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| Atomic increment | 80.40 | 0 | 0 |
| Mutex increment | 110.7 | 0 | 0 |

Atomics win on throughput/latency, more so as contention rises. The gap is modest for a single counter — don't contort complex state into atomics for this alone.

## Caveats / pitfalls

- **Caveat (skill note):** under very heavy contention, CAS retry loops (`CompareAndSwap` spin) can perform **worse** than a mutex, because failed attempts burn CPU. Benchmark the contended case; consider backoff, sharded counters, or a mutex.
- **Caveat (skill note):** never mix atomic and non-atomic accesses to the same variable; use the typed atomic for every access (vet `atomic` catches assignments like `counter = atomic.Add...`, not every race — `-race` helps).
- **Caveat (skill note):** `atomic.Value` panics if stored values change concrete type and requires consistent type; prefer `atomic.Pointer[T]` for typed pointer snapshots.
- Don't use atomics to avoid thinking about ownership for multi-word structures; that is how subtle bugs enter. The guide's own blog opens with "Someone recently pointed out that my `getResource()` function using atomics has a race condition."
- The 64-bit functions require 64-bit alignment on 32-bit platforms; keep atomic fields first in a struct or use typed atomics (which handle alignment).

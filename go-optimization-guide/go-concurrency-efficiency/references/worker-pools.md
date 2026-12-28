# Goroutine worker pools

Source: `docs/01-common-patterns/worker-pool.md`; benchmark: `docs/01-common-patterns/src/worker-pool_test.go`.

Go makes spawning a goroutine per task easy, but at scale unbounded concurrency causes memory spikes, context switching, scheduler contention and unpredictable performance. A worker pool runs a fixed number of goroutines pulling from a shared queue, applying backpressure.

## When to use a worker pool (from the guide)

Use a goroutine worker pool when:

- **The workload is unbounded or high volume.** A pool prevents uncontrolled goroutine growth that can lead to memory exhaustion, GC pressure and unpredictable performance.
- **Unbounded concurrency risks resource saturation.** Capping concurrent workers avoids overwhelming CPU, network, database or disk I/O under load.
- **You need predictable parallelism for stability.** Limiting concurrency smooths spikes and keeps behaviour consistent during traffic surges.
- **Tasks are relatively uniform and queue-friendly.** Consistent task cost gives efficient scheduling with minimal overhead and good throughput without complex coordination.

## When to avoid a worker pool (from the guide)

- **Each task must be processed immediately with minimal latency.** Queuing in a pool adds delay; for latency-critical tasks direct goroutine spawning avoids the scheduling/queueing overhead.
- **You can rely on Go's scheduler for natural load balancing in low-load scenarios.** Under light workloads the pool's management overhead may outweigh benefits.
- **Workload volume is small and bounded.** Spawning goroutines directly is simpler for limited, predictable workloads without risk of uncontrolled growth.

**Decision check:** unbounded or bursty arrival, fixed-cost tasks, a downstream resource you must protect → bounded pool. Individual requests with tight latency budget, trivial/small batches, or highly variable straggler tasks → don't queue behind a fixed pool (or use a semaphore/errgroup with limits sized to the resource).

## Sizing

- **CPU-bound tasks** (hashing, math, serialization): workers ≈ `runtime.NumCPU()` or `runtime.GOMAXPROCS(0)`, or slightly less. Matches cores without contention.
- **I/O-bound tasks** (network, disk, DB): pool can be larger than cores because workers block, but size it to the downstream capacity (DB connections, rate limits), not infinity.
- **Too many workers hurts:** scheduler contention (more runnable goroutines than Ps), context switching, memory (each goroutine holds a stack), cache thrashing → higher latency, GC activity, lower throughput.
- Measure: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -p 1,$(nproc 2>/dev/null || sysctl -n hw.ncpu)` and load tests; watch `GODEBUG=schedtrace=1000`.

## How

```go
func worker(id int, jobs <-chan int, results chan<- [32]byte) {
    for j := range jobs {
        results <- doWork(j) // CPU-bound work
    }
}

func main() {
    jobs := make(chan int, 100)
    results := make(chan [32]byte, 100)

    for w := 1; w <= 5; w++ {
        go worker(w, jobs, results)
    }
    for j := 1; j <= 10; j++ {
        jobs <- j
    }
    close(jobs)

    for a := 1; a <= 10; a++ {
        <-results
    }
}
```

Production notes:

- **Buffer the results channel** (or drain concurrently). If workers send results and the producer waits for all sends before reading, unbuffered channels deadlock once all workers block sending.
- **`errgroup` is the usual real-world choice** (the guide's 10K-connections article notes you will most likely use `errgroup`): `g, ctx := errgroup.WithContext(ctx); g.SetLimit(n)` (Go 1.20+ / current `x/sync`) then `g.Go(func() error { ... })`; `g.Wait()`. Cancel on first error via `ctx`.
- `semaphore.Weighted` (`golang.org/x/sync/semaphore`) when tasks are spawned elsewhere and you only need a concurrency cap (e.g. per-connection handlers, like the 10K connections `connLimiter := make(chan struct{}, 10000)` example).
- **`wg.Add(1)` before `go func`**, never inside the goroutine. `go vet` `waitgroup` (Go 1.25+) and staticcheck SA2000 catch it; `concurrency-check.sh static` runs SA2000.
- **No in-flight request should block forever**: give tasks a context with deadline; workers `select` on `ctx.Done()` (see `context.md`).
- **Panics in a worker** take down the process unless recovered; decide policy explicitly (`errgroup` does not recover them or pass them to `Wait`; recover inside the task if you need to survive).
- **Long-lived workers should block on channels/select**, not poll in tight loops.

## Verify with tools

- Benchmark: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b 'BenchmarkWorkerPool|BenchmarkUnbounded' ./...` (in the guide the benchmark compares unbounded goroutines vs a pool on a CPU-bound hash).
- `go test -race ./...` — always; use `bash <skill-dir>/scripts/concurrency-check.sh race`.
- Leak check: `go.uber.org/goleak` in `TestMain` catches workers left running after shutdown.
- Trace: `runtime/trace` / `go tool trace` or `GODEBUG=schedtrace=1000,scheddetail=1` to see run queue sizes, spinning threads and syscall blocking under load.
- Load test the real service (`vegeta`/`wrk`) — the pool's benefit usually appears as lower peak memory and steadier p99.

## Evidence from the guide

CPU-bound hash task, worker count 10, Apple M3 Max (`BenchmarkUnboundedGoroutines` vs `BenchmarkWorkerPool`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| Unbounded goroutines | 2,499,213 | 639,350 | 39,754 |
| Worker pool | 1,791,772 | 320,707 | 19,762 |

Faster and about half the memory/allocations; increasing workers beyond available cores made performance worse (contention).

## Caveats / pitfalls

- **Caveat (skill note):** a fixed pool with a FIFO queue gives head-of-line blocking for slow tasks; if task cost varies widely, consider more workers for the slow class, a work-stealing library, or separate pools per class. Don't silently unbounded-queue while pretending to cap concurrency: bound both workers and queue (passive shedding, `go-network-performance/references/resilience.md`).
- **Caveat (skill note):** `errgroup.SetLimit(n)` makes `g.Go` block until a slot frees (backpressure by blocking the caller). With `WithContext` it cancels remaining work on first error — check that's the desired semantics.
- **Caveat (skill note):** task results/order are not preserved by simple worker pools; use indexed results or ordered pipelines if needed.
- **Caveat (skill note):** modern Go (1.25+) has `sync.WaitGroup.Go` to run a func in a new goroutine with `Add(1)` handled; still need your own limit for bounded concurrency.
- Pool sizing numbers from the guide are hardware-specific (Apple M3 Max, 10 workers); always benchmark on the target hardware and workload.

# Memory efficiency and Go's garbage collector (GOGC, GOMEMLIMIT, weak refs)

Source: `docs/01-common-patterns/gc.md`; cross-references: `docs/02-networking/10k-connections.md` (GOGC=50 mention), `docs/03-version-tracking/index.md` (Go 1.26 GC findings).

## How Go's GC works (what the tuning is fighting)

- **Non-generational, concurrent, tri-color mark-and-sweep.** No young/old generations; all objects are treated equally; concurrent marking + write barriers keep correctness while the program runs.
- **Brief stop-the-world pauses** at start and mark termination — typically well under 100 microseconds even with large heaps/hundreds of goroutines. Still matter for tail latency.
- **GC cost scales with allocation rate and live heap** (marking, scanning, write barriers). So reducing allocations/live heap (pooling, prealloc, stack allocation, batching) is usually the first and best lever.
- **Incremental marking** spreads work; concurrent sweeping reuses memory without halting.
- **`GOGC`** controls how often GC runs: default `100` = trigger when heap grows 100% since the last collection. **`GOMEMLIMIT`** is a soft limit on total runtime memory (heap + runtime structures), useful for containers.
- **Weak references** (Go 1.24+ `weak` package): pointers that don't keep an object alive.

## When to tune GC (from the guide)

- **"Always profile first."** Use pprof/traces to confirm GC activity is actually a bottleneck before changing settings.
- **"Change settings incrementally."** E.g. GOGC 100 → 150 means GC runs less often, using less CPU and more memory.
- **"Verify impact."** Validate with profiling data that the change had a positive effect; otherwise it is easy to make things worse.
- The guide's default stance: *"In most cases, manually tweaking it offers little benefit—and in many, it actually makes things worse… Unless you've profiled a specific bottleneck and understand the trade-offs, it's usually best to leave GOGC alone."*
- **GOMEMLIMIT** is for a concrete memory budget: containers/Kubernetes/OS limits where the Go GC doesn't know the cap and the OOM killer would terminate the process. Example from the guide: a 512 MiB container → `GOMEMLIMIT=400MiB`, leaving headroom for non-heap runtime memory (stacks, OS threads, runtime structures).
- **`GOMEMLIMIT=X` with `GOGC=off`** (or very high GOGC): only when memory availability is fixed/predictable (containers/VMs) and usage patterns are well understood and stable; memory grows freely until the limit, then GC runs. The guide warns: benchmark with the real workload; disabling automatic GC can backfire if the app produces many short-lived allocations; monitor memory pressure and GC pauses (`runtime.ReadMemStats`/pprof).
- **Higher GOGC** (less frequent GC) is considered in low-garbage CPU-bound workloads after profiling (Cloudflare tuned GOGC=11300 on a low-allocation crypto workload; Uber did dynamic tuning after profiling/metrics/automation). These are exceptions backed by measurements, not defaults.
- **Lower GOGC** (more frequent, shorter cycles) controls memory growth at CPU cost (the 10K-connections article mentions `GOGC=50` for that scenario — see caveat).

## Practical strategy order (guide's "Practical Strategies for Reducing GC Pressure")

1. **Prefer stack allocation** — avoid needless escapes; `go build -gcflags="-m"` (→ `stack-escape.md`).
2. **Use `sync.Pool` for short-lived, reusable, expensive-to-allocate objects** (→ `object-pooling.md`).
3. **Batch allocations** — e.g. one `make([]User, 0, 1000)` instead of 1000 small struct allocations (→ `memory-preallocation.md`, `go-io-efficiency/references/batching.md`).
4. Only then consider **`GOMEMLIMIT`** (memory ceiling) and **`GOGC`** changes.

## Weak references (Go 1.24+)

For memory-sensitive structures where a cache/dedup map/canonicalization table should not extend an object's lifetime:

```go
import "weak"

data := &Data{Value: "Important"}
wp := weak.Make(data)      // weak pointer: doesn't keep data alive
fmt.Println(wp.Value())    // *Data or nil
data = nil
runtime.GC()
if v := wp.Value(); v == nil {
    // target may have been collected
}
```

- **Always check the result of `Value()`** — it can return `nil` at any time once no strong references remain.
- Use for caches / dedup maps / object graphs; not for ownership. Weak refs address retained-live-heap memory, not allocation rate.

## How to configure

```bash
GOGC=100              # default: collect when heap doubles
GOGC=off              # disables GC pacing; only with a memory limit or short-lived CLI
GOMEMLIMIT=400MiB     # soft memory ceiling (e.g. 512MiB container)
GOGC=off GOMEMLIMIT=2GiB ./my-app
GOGC=100 GOMEMLIMIT=4GiB ./your-service
```

```go
import "runtime/debug"
debug.SetMemoryLimit(2 << 30) // 2 GiB programmatically
```

Combine them: GOGC controls frequency based on heap growth; GOMEMLIMIT constrains total memory and makes the GC more aggressive as the ceiling approaches (more CPU near the limit).

## Verify with tools

- `GODEBUG=gctrace=1 ./app` — GC frequency, heap sizes, CPU; look before/after any change.
- `bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh heap http://localhost:6060` (inuse_space = live/retained; allocs for allocation rate) and CPU profile for GC functions (`runtime.gcDrain`, `gcBgMarkWorker`, `mallocgc`).
- `go tool trace` for GC pauses/latency impact; `runtime/metrics` or `ReadMemStats` for production monitoring.
- Load test with the real allocation profile (`go-perf-workflow/references/benchmarking.md`); check both RSS/peak memory and p99 latency/CPU — tuning trades one for the other.
- For weak refs: `weak.Pointer.Value()` nil checks + `go vet`/`-race` on concurrent use.

## Caveats / pitfalls

- **Caveat (skill note):** the `GOGC=50` line in the 10K-connections article is a scenario suggestion, not general advice; the guide's GC article says profile first and prefer reducing allocations. In containers prefer `GOMEMLIMIT` with headroom; lowering GOGC increases CPU and GC frequency.
- **Caveat (skill note):** `GOMEMLIMIT` is soft — Go can exceed it briefly; don't set it at or near the hard container limit. Leave headroom for non-heap memory (goroutine stacks, OS threads, runtime metadata, cgo).
- **Caveat (skill note):** Go 1.26's Green Tea GC and allocation changes alter GC behaviour across versions (`go-build-and-versions/references/version-performance.md`); re-measure after upgrading instead of carrying old GOGC values forward.
- `GOGC=off` without a limit is only defensible for short-lived CLI tools; for long-running services it risks unbounded growth.
- Tuning does not fix a leak: if `inuse_space` grows steadily, look for retained references (goroutines, maps, slices into large buffers, pools) before touching GC knobs.

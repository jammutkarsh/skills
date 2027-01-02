# Object pooling (`sync.Pool`)

Source: `docs/01-common-patterns/object-pooling.md`. Benchmark: `docs/01-common-patterns/src/object-pooling_test.go`.

Pooling recycles objects so the allocator and garbage collector do not pay for a fresh object on every use. Go's `sync.Pool` does this with minimal code and no guaranteed retention (the runtime may drop pooled items).

## When to use `sync.Pool` (from the guide)

Use `sync.Pool` when:

- You have **short-lived, reusable objects** (e.g. buffers, scratch memory, request state). Pooling avoids repeated allocations and lets you recycle memory efficiently.
- **Allocation overhead or GC churn is measurable and significant.** Reusing objects reduces heap allocations, which lowers garbage-collection frequency and pause times.
- The object's **lifecycle is local and can be reset between uses.** When objects don't need complex teardown and are safe to reuse after a simple reset, pooling is straightforward and effective.
- You want to **reduce pressure on the garbage collector in high-throughput systems.** In systems handling thousands of requests per second, pooling helps maintain consistent performance and minimizes GC-related latency spikes.

## When to avoid `sync.Pool` (from the guide)

Avoid `sync.Pool` when:

- **Objects are long-lived or shared across multiple goroutines.** `sync.Pool` is optimized for short-lived, single-use objects and doesn't manage shared ownership or coordination.
- **The reuse rate is low** and pooled objects are not frequently accessed. If objects sit idle in the pool, you gain little benefit and may even waste memory.
- **Predictability or lifecycle control is more important than allocation speed.** Pooling makes lifecycle tracking harder and may not be worth the tradeoff.
- **Memory savings are negligible or code complexity increases significantly.** If pooling doesn't provide clear benefits, it adds unnecessary complexity.

**Decision check:** If the code allocates per-request scratch objects in a measured hot path, and each object can be fully reset and returned synchronously → pool. If the object outlives the call, is shared, needs teardown, or reuse is rare → don't pool.

## How

```go
var bufPool = sync.Pool{
    New: func() any { return new(bytes.Buffer) },
}

func handleRequest(payload []byte) {
    buf := bufPool.Get().(*bytes.Buffer)
    defer bufPool.Put(buf)
    buf.Reset() // reposition offsets; the backing array is kept
    buf.Write(payload)
    // use buf synchronously; do not hand buf.Bytes() to code that outlives this call
}
```

- **Use pointer values** (`*bytes.Buffer`, `*[]byte`, `*encoderState`). Putting non-pointer values (a `[]byte` slice, a struct) into `sync.Pool` allocates on Put/Get — `staticcheck` flags this as `SA6002`.
- **Reset before use**; `bytes.Buffer.Reset()` keeps the backing array so the next write does not allocate.
- **Return in the same goroutine/workflow that got it**, after all use is finished. Never `Put` an object while a goroutine or slice still references it.
- **Copy data out before returning.** If downstream code retains a slice into a pooled buffer, the next user overwrites it and you get data corruption/races (the guide's long-lived-connections article shows `data := buf[:n]; go process(data)` pinning the whole 4 KB buffer; copy with `data := make([]byte, n); copy(data, buf[:n])`).
- **Drop oversized buffers instead of re-pooling** — `Reset()` does not shrink capacity, so a pooled buffer that grew to 1 MB keeps 1 MB alive (`n < capThreshold` guard before `Put` is a common pattern; not from the guide, but it follows from `Reset` keeping the backing array).
- **Don't pool objects with deferred/asynchronous completion** (e.g. `defer Put(buf)` then passing `buf` to a goroutine) — return only after the last use.
- Pooled values must not be copied after first use; `go vet copylocks` catches `sync.Pool` copies.

## Verify with tools

- Benchmark: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh` / `go test -run '^$' -bench BenchmarkWithPooling -benchmem ./...` — compare `ns/op`, `B/op`, `allocs/op` against the non-pooled version; use `-benchtime` and `-count` and `benchstat`.
- Static check: `bash <skill-dir>/scripts/memory-check.sh pool ./...` → `staticcheck -checks SA6002 ./...` + `go vet -copylocks`.
- Profiles: alloc_space profile should lose the site from `runtime.mallocgc` hot spots; heap `inuse_space` should not grow from pooled buffers retaining large capacities.
- Run `go test -race ./...` for pooled state shared across handlers.

## Evidence from the guide

4 KB payload written per call into a fresh `bytes.Buffer` vs a pooled one, Apple M-series (`BenchmarkWithoutPooling` vs `BenchmarkWithPooling`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| Without pooling | 864 | 4,096 | 1 |
| With pooling | 42 | 0 | 0 |

≈20× throughput and zero per-call allocation after warm-up. The win is entirely from reusing the already-sized backing array.

## Caveats / pitfalls

- **Caveat (skill note):** pooled buffers are a memory *retention* hazard as well as a saving. Cap the size you are willing to keep; drop huge ones. `Reset()` never releases capacity.
- **Caveat (skill note):** the guide's benchmark is single-goroutine. Under high parallelism, `sync.Pool` access has per-P costs and the GC may clear the pool (with a victim-cache grace period), so wins are smaller than the microbenchmark; always benchmark in target conditions (`-cpu`, `RunParallel`).
- Don't pool `error` values, closures, or request objects that carry pointers to large graphs — pool small scratch storage only.
- If objects are returned via `defer` in a loop/iterator, the `Put` happens at function exit, not loop end — pool pressure can rise; put explicitly at the end of each iteration.

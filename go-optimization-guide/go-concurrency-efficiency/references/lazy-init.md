# Lazy initialization (`sync.Once`, `OnceValue`, `OnceValues`)

Source: `docs/01-common-patterns/lazy-init.md`; blog: `docs/blog/posts/atomic_init.md`.

Lazy initialization defers constructing a value until first use: faster startup, less memory for resources that may never be used, and a one-time guarantee under concurrency.

## When to choose lazy initialization (from the guide)

- **When resource initialization is costly or involves I/O.** Delaying construction avoids paying for setup — opening files, querying databases, loading large structures — unless it is actually needed.
- **To improve startup performance and memory efficiency.** Deferring work until first use lets the application start faster and avoid allocating memory for resources that may never be used.
- **When not all resources are needed immediately or at all during runtime.** Avoid initializing fields/services that only apply to specific code paths.
- **To guarantee a block of code executes exactly once despite repeated calls.** `sync.Once` gives thread-safe, one-time setup in concurrent environments.

**When it is the wrong tool (skill check):** initialization is cheap; or failing fast at startup is required (missing config/cert should be a startup error, not a first-request panic); or tests depend on deterministic init order; or initialization must be retried after failure (`OnceValues` caches the error too — wrap a loader with retryable logic if needed).

## How

```go
// Explicit form — good when initialization does more than return a value.
var (
    resource *MyResource
    once     sync.Once
)

func getResource() *MyResource {
    once.Do(func() {
        resource = expensiveInit()
    })
    return resource
}

// Go 1.21+: concise forms for value-returning initializers.
var getResourceV = sync.OnceValue(func() *MyResource {
    return expensiveInit()
})

var getConfig = sync.OnceValues(func() (*Config, error) {
    return loadConfig("config.yml")
})

func processData() {
    cfg, err := getConfig()
    if err != nil { /* handle */ }
    _ = cfg
}
```

- `sync.OnceValue` (one result) / `sync.OnceValues` (multiple results, e.g. value + error) run the function exactly once and return the same results to every caller. `sync.OnceFunc` wraps a `func()`.
- `sync.Once` remains the general form when initialization has side effects or no immediate return value.
- **Errors are cached**: if `OnceValues`'s loader fails, every caller gets the same error forever. For retryable initialization (transient network/db), don't use `OnceValues` directly — guard a successful result with `sync.Mutex`/`atomic.Pointer`, or initialize a retrying client lazily.
- **Avoid initialization cycles / blocking inside `once.Do`**: a loader that calls back into the same `getResource` deadlocks.

## Custom atomic lazy initialization: rarely worth it

The article says it is technically possible to replace `sync.Once*` with atomics (`CompareAndSwap`, `Load/Store`) and in rare, performance-critical paths this can avoid small overhead. **But the trade-off is complexity**: you lose safety guarantees and clarity, and concurrency bugs are easy to introduce. "Unless profiling shows that `sync.Once` is a bottleneck, the standard versions are almost always the better choice. That said, it's rarely worth the tradeoff."

The blog ("Lazy initialization in Go using atomics") shows why:

- Naive `initialized atomic.Bool` + `CompareAndSwap` publishes the flag/pointer before the resource is ready → another goroutine can return a half-built resource (the author's original bug).
- A pointer CAS version can run `expensiveInit()` multiple times when several goroutines see nil concurrently.
- The three-state protocol (`0` untouched, `1` in progress, `2` done) with a wait loop (`runtime.Gosched()`) works but **spins forever if `expensiveInit()` panics**, and demands careful ordering; the author concludes `sync.Once` is the practical answer.
- If you truly need a custom atomic init: handle panics, store the value before setting the "done" state, use typed atomics (`atomic.Pointer[T]`), test under `-race` and stress, and benchmark to prove `sync.Once` is actually hot.

## Benchmarking / verifying

- There is typically **nothing specific to benchmark** for lazy init: the benefit is the avoided cost of initialization. Measure startup time, memory, and first-use latency before/after; don't expect a throughput delta.
- `go test -race ./...` — required for any lazy-init change; concurrent first-use is exactly where races hide (`bash <skill-dir>/scripts/concurrency-check.sh race`).
- Write a test that calls the getter concurrently from many goroutines and asserts the initializer ran once (atomic counter inside the initializer).
- Check startup with profiles/metrics if startup time is the goal; check that a resource that is never used never allocates/opens.

## Caveats / pitfalls

- **Caveat (skill note):** `sync.Once`'s fast path after initialization is a single atomic load — cheap; do not replace it with custom atomics for "performance" without a profile showing contention there. `OnceValue` adds negligible overhead.
- **Caveat (skill note):** a panic inside `sync.Once.Do`/`OnceValue` is propagated and the function is considered done (subsequent calls won't retry); the same applies to custom init unless handled.
- **Caveat (skill note):** lazy init hides dependency failures until first use and makes tests order-dependent; for required config/services, fail fast at startup instead.
- Don't store `sync.Once` by value in a struct that gets copied (`go vet copylocks`); use a pointer receiver / pointer field.

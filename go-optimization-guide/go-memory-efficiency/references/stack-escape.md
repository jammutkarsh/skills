# Stack allocations and escape analysis

Source: `docs/01-common-patterns/stack-alloc.md`; benchmark: `docs/01-common-patterns/src/stack-alloc_test.go`.

The compiler's **escape analysis** decides whether a variable can live on the stack (cheap, automatically freed when the function returns) or must "escape" to the heap (allocator + GC cost). Stack allocation is faster and garbage-free, but not every escape is worth preventing.

## When to optimize for stack allocation (from the guide)

When to avoid escape:

- **In performance-critical paths.** Reducing heap usage in tight loops/latency-sensitive code lowers GC pressure and speeds execution.
- **For short-lived, small objects.** These can be stack-allocated efficiently without involving the GC, reducing memory churn.
- **When you control the full call chain.** If the object stays within your code and you can restructure to avoid escape, it's often worth the small refactor.
- **If profiling reveals GC bottlenecks.** Escape analysis helps target and shrink memory-heavy allocations identified in real traces.

## When it's fine to let values escape (from the guide)

- **When returning values from constructors or factories.** Returning a pointer from `NewThing()` is idiomatic Go even if it causes an escape — it improves clarity and usability.
- **When objects must outlive the function** (stored in a global, sent to a goroutine, saved in a struct) — escaping is necessary and correct.
- **When allocation size is small and infrequent.** If it isn't on a hot path, the benefit of avoiding it is negligible.
- **When preventing escape hurts readability.** Awkward code to keep everything on the stack reduces maintainability for a micro-optimization that won't matter.

**Decision check:** profile/benchmark shows heap allocations at a hot small-object site you control and the refactor stays clean → eliminate the escape. Constructors, long-lived objects, cold paths, or ugly rewrites → let it escape.

## What causes escapes (common cases)

| Cause | Example |
|---|---|
| Returning a pointer to a local | `func f() *int { x := 10; return &x }` |
| Closure capturing a local | `func f() func() int { x := 5; return func() int { return x } }` |
| Interface conversion / dynamic type | `func toInterface(i int) any { return i }` |
| Assigning to a global or struct field that outlives the call | `global = &x` |
| Sending a pointer on a channel / to a goroutine | `go func(p *T) {...}(&t)` |
| Large composite literals / slices that don't fit or escape | `make([]int, 10000)` returned; large struct literals |
| `sync.Pool` values, maps/slices stored beyond call | `pool.Put(&x)`; `m["k"] = &x` |

## How to see and reduce escapes

```bash
go build -gcflags="-m" ./...      # "x escapes to heap", "moved to heap: x", "leaking param", "can inline ..."
go build -gcflags="-m=2" ./...    # detailed reasons (inlining, parameter leakage, etc.)
go build -gcflags="all=-m" ./...  # include dependencies (noisy)
```

Typical low-risk shape changes:

```go
// Returning a value instead of a pointer when the caller doesn't need identity:
func newUser(name string) User { return User{Name: name} }   // value type; caller decides
// Small read-only helpers can take values:
func printUser(u User) { fmt.Println(u.Name) }
// Avoid capturing large locals in long-lived closures; pass what you need.
// Avoid boxing values into interfaces inside hot loops (see interface-boxing.md).
```

- **Inlining interacts with escape analysis:** a pointer returned from a small function that gets inlined may not escape at its call site. Don't predict `-m` results — read the actual diagnostics.
- **Preallocate/batch to reduce allocation count** (a slice of structs instead of many pointers) also cuts GC objects (`memory-preallocation.md`).
- **Returning values** (not pointers) from constructors avoids forcing heap placement when the caller copies them; returning pointers from constructors is fine (guide explicitly allows escaping).

## Verify with tools

- `bash <skill-dir>/scripts/memory-check.sh escape ./...` — runs `go build -gcflags=-m` and filters to escape/heap lines; add `--detail` for `-m=2`. Or run the commands above directly.
- Benchmark allocations at the changed site: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b 'BenchmarkStack|BenchmarkHeap' ./...`; `-benchmem` shows `B/op` and `allocs/op`.
- `bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh allocs <url>` — alloc_space shows whether the site moved out of the top allocation list.
- **Beware benchmark harness effects** (the guide's own example): `BenchmarkStackAlloc` 0.2604 ns, 0 B, 0 allocs vs `BenchmarkHeapAlloc` 0.2692 ns, 0 B, 0 allocs — because the pointer returned in the benchmark never escapes in a meaningful way, so the compiler kept it on the stack. The forced escape (`sink = d` global) shows the real cost: 10.55 ns, 24 B, 1 alloc — roughly 40× slower per call.

## Evidence from the guide

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| StackAlloc (value return) | 0.2604 | 0 | 0 |
| HeapAlloc (pointer return, in benchmark harness) | 0.2692 | 0 | 0 |
| HeapAllocEscape (pointer stored to global) | 10.55 | 24 | 1 |

Takeaway: an apparent "return pointer → heap allocation" is not guaranteed; verify in the real call context, not just in an isolated microbenchmark.

## Caveats / pitfalls

- **Caveat (skill note):** the guide's escape list is illustrative, not exhaustive; `-gcflags=-m` output is the source of truth for the current compiler/Go version. Interfaces, `reflect`, `defer` with closures, variadic args (`...any`), `append` growth, and goroutine boundaries commonly cause escapes.
- Chasing every escape in a cold helper makes code worse for no measured win; the guide explicitly lists readability as a reason to stop.
- Escaping to the heap is not a bug; it is often required for correctness (object outlives stack frame). Don't "fix" escapes by returning dangling pointers or unsafe tricks.
- `go build -gcflags="-m"` diagnostics are compile-time only; inlining can change them between Go releases.

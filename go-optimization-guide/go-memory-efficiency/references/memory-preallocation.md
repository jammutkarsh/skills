# Memory preallocation (slices and maps)

Source: `docs/01-common-patterns/mem-prealloc.md`; over-allocation counter-example: `docs/blog/posts/cpp_optimizations_can_slow_go.md`; benchmark: `docs/01-common-patterns/src/mem-prealloc_test.go`.

Slices and maps grow automatically. Growth allocates a bigger backing array/hash table and copies existing data, adding CPU, memory pressure and GC work. When the final size is known or can be estimated, `make` with capacity avoids that.

## When to preallocate (from the guide)

Preallocate when:

- **The number of elements in slices or maps is known or reasonably predictable.** Allocating memory up front avoids repeated resizing as the structure grows.
- **Your application involves tight loops or high-throughput data processing.** Preallocation reduces per-iteration overhead and keeps performance steady under load.
- **Minimizing garbage-collection overhead is crucial** for your application's performance. Fewer allocations mean less work for the GC, lower latency and more consistent behaviour.

## When to avoid preallocation (from the guide)

Avoid preallocation when:

- **The data size is highly variable and unpredictable.** A fixed-size preallocation risks being too small (reallocations) or too large (wasted memory).
- **Over-allocation risks significant memory waste.** Reserving more memory than needed increases the application's footprint and can hurt cache locality or trigger unnecessary GC activity.
- **You're prematurely optimizing.** Always verify with profiling. Preallocation is effective only when it addresses a real bottleneck or allocation hotspot in your workload.

**Decision check:** known/estimable final length and the loop shows up in allocation profiles → preallocate with a realistic bound. Unknown/variable size or unmeasured → leave `append` alone (or use a conservative estimate only after measuring).

## How

```go
// Slice with known element count (append pattern):
result := make([]int, 0, 10000)
for i := 0; i < 10000; i++ {
    result = append(result, i)
}

// Slice that will be fully populated (avoids append/bounds-check growth):
result := make([]int, 10000)
for i := range result {
    result[i] = i
}

// Map with a capacity hint (Go 1.11+):
m := make(map[int]string, 10000)
for i := 0; i < 10000; i++ {
    m[i] = fmt.Sprintf("val-%d", i)
}

// Many small objects: one slice of structs is one allocation, not N:
users := make([]User, 0, 1000)
```

- **Slice growth:** capacity doubles up to 256 elements, then the factor tapers toward 1.25x (appending to a full `[]int` of cap 1024 gives 1536). Exact caps depend on element size and Go version; preallocate a known large size instead of relying on them.
- **Capacity hint for maps:** avoids rehashing/resizing during insertion; it is a hint, not a limit.
- **Estimate close, not max:** preallocating `n` when only `n/4` elements are used wastes memory. The C++-habits blog preallocated a monotonic stack with capacity `n/4` instead of letting `append` grow: it cut allocations from 15 to 2 but used **more** memory (1,007,620 vs 862,847 B/op) and was no faster (175,021 vs 174,419 ns); capacity `n` was worse still.
- **`cap` is not a limit:** appending beyond capacity reallocates as usual. `make([]T, 0, n)` has length 0.
- **Avoid retaining large backing arrays:** a subslice keeps the whole array alive; `slices.Clip(s)` (Go 1.21+) caps capacity if a long-lived slice was cut from a large one (skill note; useful when handing out slices).
- **Batch allocations:** allocating `[]User` once beats `[]*User` with 1000 separate allocations for GC pressure and locality (guide GC article).

## Verify with tools

- `bash <skill-dir>/scripts/memory-check.sh prealloc ./...` → runs `prealloc -forloops` (pinned to a build compatible with current Go): reports slice declarations in loops that could be preallocated. Review each finding against the guide's conditions (is the bound known? is over-allocation likely?).
- `makezero` (optional; `go install github.com/ashanbrown/makezero@latest`) flags the buggy variant: a slice made with non-zero length then appended to (`make([]T, n)` + `append` → leading zero elements). Flagged in golangci-lint too.
- Benchmark: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b BenchmarkAppend ./...`; compare `ns/op`, `B/op`, `allocs/op`; test the selected capacity against the actual workload size.

## Evidence from the guide

Appending 10,000 ints without vs with preallocation (`BenchmarkAppendNoPrealloc` vs `BenchmarkAppendWithPrealloc`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| No preallocation | 28,539 | 357,626 | 19 |
| With `make([]int, 0, 10000)` | 7,093 | 81,920 | 1 |

## Caveats / pitfalls

- **Caveat (skill note):** `prealloc -forloops` is off by default upstream (default only checks `range` loops); the bundled script passes `-forloops` so classic `for i := 0; i < n; i++` loops are covered. v1.1.0 from `go install ...@latest` fails on Go 1.27 with `package "fmt" without types`; the script rebuilds it against current `golang.org/x/tools`.
- Preallocating inside a helper that returns the slice is still an escape if the caller keeps it — correct and fine; the saving is the avoided growth allocations, not stack placement.
- For tiny capacities (< a few hundred elements) the gain is in the noise; don't add noise to code for it.
- For maps, capacity hints help most with large known counts; they don't change lookup behaviour. In Go 1.24+ maps use Swiss Tables, but the hint's purpose (avoid growing/rehashing) is unchanged.

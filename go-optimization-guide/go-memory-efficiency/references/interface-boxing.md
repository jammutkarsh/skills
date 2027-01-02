# Avoiding interface boxing on hot paths

Source: `docs/01-common-patterns/interface-boxing.md`; benchmark: `docs/01-common-patterns/src/interface-boxing_test.go`.

Assigning a concrete value to an interface wraps it as (type descriptor, data pointer). For a non-pointer value this copies the value; when the interface escapes, that copy lands on the heap. For large structs in tight loops / slices of interfaces this adds copying, allocations and GC pressure.

## When boxing is acceptable (from the guide)

Section "When Interface Boxing Is Acceptable" — keep the interface in these cases:

- **When abstraction is more important than performance.** Interfaces enable decoupling and modularity; for a clean, testable API, boxing cost is negligible compared to the abstraction benefit (`type Storage interface { Save([]byte) error }`).
- **When values are small.** Boxing small values (`int`, `float64`, small structs) still causes heap allocations in modern Go, but the overhead is far lower than boxing large structs. The real concern is boxing inside tight loops/high-frequency paths where small allocations accumulate.
- **When values are short-lived.** Used briefly (logging, interface-based sorting) → minimal overhead (`fmt.Println("value:", someStruct)`).
- **When dynamic behavior is required.** Runtime polymorphism needs interfaces; boxing is then idiomatic (`for _, s := range []Shape{Circle{}, Square{}}`).

## When to avoid boxing (the guide's "How to Avoid Interface Boxing")

- **Use pointers when assigning large values to interfaces** (where the method set permits) — store an 8-byte pointer rather than copying the whole struct. `shapes = append(shapes, &s)` instead of `shapes = append(shapes, s)`; for already-allocated slices use `&tasks[i]` to avoid a per-iteration copy.
- **Avoid interfaces in hot paths** when the concrete type is known and stable — compute-intensive or allocation-sensitive functions should take concrete types.
- **Use type-specific containers.** Prefer typed slices/collections (or generics, skill note) over `[]interface{}` / `[]any`.
- **Benchmark and inspect with pprof.** Use `go test -bench -benchmem` and pprof; `runtime.convT*` frames (`convT`, `convTnoptr`, `convT64`, `convTstring`) in a CPU profile indicate boxing. The guide's `runtime.convT2E` no longer exists.

**Decision check:** large values (> hundreds of bytes to KBs) entering interfaces inside loops/collections on an allocation- or copy-hot path, *and* the abstraction isn't worth the cost → switch to pointer/typed container. Small values, cold code, or APIs valued for decoupling → leave it.

## How

```go
type Worker interface { Work() }

type LargeJob struct { /* ~4 KB payload */ }
func (LargeJob) Work() {}

// Before: every append copies the full struct into the interface value.
var shapes []Worker
for i := 0; i < 1000; i++ {
    s := Square{Size: float64(i)}
    shapes = append(shapes, s)
}

// After: store a pointer (method set permitting).
for i := 0; i < 1000; i++ {
    s := Square{Size: float64(i)}
    shapes = append(shapes, &s)
}
// or, when the values already live in a slice:
for i := range tasks {
    results = append(results, &tasks[i])
}
```

- Use generics for typed containers (`func Map[T, U any]([]T, func(T) U) []U`) instead of `[]any` when the concrete type is known (skill note — Go 1.18+).
- If a value receiver method set is required, passing a pointer still satisfies it; pointer-receiver-only methods require a pointer anyway.
- Go 1.22+ loop variables are per-iteration, so appending `&s` inside the loop is safe (older Go needed a fresh variable or `&slice[i]`). Still prefer `&tasks[i]` when values already exist in a slice to avoid the extra copy into `s`.

## Verify with tools

- Benchmark with allocation reporting: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b 'BenchmarkBoxed|BenchmarkPointer' ./...` (or `go test -run '^$' -bench . -benchmem -count=10`), compare with `benchstat`.
- Profile: capture allocs with `bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh allocs http://localhost:6060`, where boxing is charged to the function doing the conversion (pprof hides the runtime frame); `runtime.convT*` shows up in a CPU profile; `-gcflags=-m` shows `moved to heap` / `escapes to heap` at the conversion.
- Check the real downstream behaviour: both value and pointer boxing allocate when the value escapes; the win is smaller copies and fewer bytes moved, not always zero allocations.

## Evidence from the guide

1000 large (~4 KB) structs assigned to an interface slice (`BenchmarkBoxedLargeSlice` vs `BenchmarkPointerLargeSlice`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| Boxed value slice | 404,649 | ~4.13 MB | 1011 |
| Pointer slice | 340,549 | ~4.13 MB | 1011 |

~19% faster with pointers (avoids copying the 4 KB struct per assignment; both allocate because everything escapes into the slice).

Large struct passed to a function taking the interface (`BenchmarkCallWithValue` vs `BenchmarkCallWithPointer`):

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| CallWithValue | 422.5 | 4096 | 1 |
| CallWithPointer | 379.9 | 4096 | 1 |

~11% faster; both allocate one 4 KB object because the argument escapes into the interface.

## Caveats / pitfalls

- **Caveat (skill note):** the guide states modern Go always allocates on boxing regardless of size. In practice the compiler can eliminate boxing allocations when the interface value does not escape (e.g. a short-lived inlined conversion), and small-value boxing may be cheap. Verify with `-benchmem` and `-gcflags=-m` instead of assuming; `var i any = 42` under `go test` may or may not allocate depending on context.
- Passing a pointer does not avoid allocation when the pointee itself escapes (see CallWithPointer: still 4096 B, 1 alloc) — it avoids the *copy*. If both the struct and the pointer allocation are hot, consider keeping values concrete or reusing per-request storage (see `object-pooling.md`).
- Don't contort public APIs or remove useful interfaces on cold paths purely because boxing is "bad"; the guide explicitly prefers abstraction when performance is not the constraint.
- `[]any` forces every element through an interface (type descriptor + pointer) and prevents generic specialization; typed containers are usually clearer and faster.

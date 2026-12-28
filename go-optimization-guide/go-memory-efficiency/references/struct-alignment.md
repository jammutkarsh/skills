# Struct field alignment and false sharing

Source: `docs/01-common-patterns/fields-alignment.md`; benchmark: `docs/01-common-patterns/src/fields-alignment_test.go`.

Go aligns struct fields by type alignment and inserts padding. Bad ordering inflates struct size (memory footprint, bandwidth, GC scanning work). Fields written by different goroutines on the same 64-byte cache line cause **false sharing**: writes invalidate the other core's cache line even though the fields are unrelated.

## When to align structs (from the guide)

The guide says: **"Always align structs. It's free to implement and often leads to better memory efficiency without changing any logic—only field order needs to be adjusted."** Its guidelines:

- **Order fields from largest to smallest.** Larger fields first lets the compiler avoid padding; smaller fields fill gaps naturally.
- **Group fields of the same size together** so the compiler packs them efficiently.
- **Insert padding intentionally when needed.** In concurrent code, separate fields accessed by different goroutines to prevent false sharing.
- **Avoid interleaving small and large fields** — mixing sizes leads to padding waste.
- **Use the `fieldalignment` linter to verify.**

## Caveat (skill note): when it may not matter — read before mechanically reordering

This section is a skill note beyond the guide, whose guidance above is "Always align structs". The `fieldalignment` analyzer's own help is the counterweight: its diagnostics "very rarely indicate a significant problem", which is why the analyzer "is not included in typical suites such as vet or gopls". So:

- **Worth doing:** structs allocated in very large numbers (slices/arrays/heap objects — e.g. 10 million instances), hot loops over many structs, memory-bandwidth-bound workloads, cache-sensitive data structures, hot per-goroutine counters sharing a cache line.
- **Skip or don't sweat it:** a handful of long-lived config/repo structs, readability-driven domain grouping, public structs whose field order is part of the API contract, structs whose layout is consumed by something else:
  - positional composite literals (`T{1, 2}`) in the package or tests — reordering breaks compilation,
  - `unsafe.Offsetof`, unsafe pointer arithmetic/punning, assembly,
  - `encoding/binary`, `encoding/asn1`, `encoding/xml`-tagged structs, `x/crypto/ssh` arguments,
  - fields accessed with 64-bit `sync/atomic` (alignment requirements),
  - **Caveat (skill note):** JSON field order follows struct declaration order for untagged fields — reordering changes marshaled key order (golden tests/diffs may notice).
- **Caveat (skill note):** the refusal list above comes from `betteralign`'s help, not from the guide: `betteralign` reports structs whose field order the code relies on (positional composite literals, `unsafe.Offsetof`/pointer arithmetic/assembly, `encoding/binary`/`asn1`/`xml`, 64-bit `sync/atomic` field access, constant `reflect` field index) but refuses to rewrite them.
- Don't chase this before allocation/GC measurements: if the struct is not numerous or hot, readability wins.

## How

Alignment on 64-bit: pointers, `string`, slices, interfaces, `int64`/`uint64`/`float64`, `complex128` → 8 bytes; `int32`/`uint32`/`float32`/`complex64` → 4; `int16`/`uint16` → 2; `bool`/`byte`/`int8` → 1. Sizes differ from alignment (`string`/interface 16 bytes, slice 24).

```go
type PoorlyAligned struct { // 24 bytes on 64-bit (padding between fields)
    flag  bool  // 1 + 7 pad
    count int64 // 8
    id    byte  // 1 + 7 pad
}

type WellAligned struct { // 16 bytes: 8 + 1 + 1 + 6 pad
    count int64
    flag  bool
    id    byte
}
```

**False sharing fix** (separate hot fields onto their own cache lines):

```go
type SharedCounterBad struct {
    a int64
    b int64 // same 64-byte line as a
}

type SharedCounterGood struct {
    a int64
    _ [56]byte // padding so a and b do not share a cache line
    b int64
}
```

`golang.org/x/sys/cpu.CacheLinePad` can be embedded for the same effect (`cpu.CacheLinePad{...}`; skill note). The guide used `[56]byte`; 64 bytes is a common line size, but isolate only fields you have measured as contended (atomic counters, per-worker stats). Alternative: shard counters per P/worker and sum later.

## Verify with tools

```bash
bash <skill-dir>/scripts/memory-check.sh alignment ./...          # fieldalignment (check-only, read-only)
bash <skill-dir>/scripts/memory-check.sh alignment -fix ./...     # betteralign -apply (rewrites fields, preserves comments)
```

Manual equivalents:

```bash
fieldalignment ./...            # prints "X has size 24 but the optimal size is 16 leading to a waste of 8 bytes (33%)"
fieldalignment -fix ./...       # applies suggested fixes (official analyzer)
betteralign ./...               # drop-in replacement; also reports GC pointer-bytes
betteralign -apply -diff ./...  # preview rewrite as diff
```

After any rewrite: `go build ./... && go test ./...` (betteralign's help says "Build and test after rewriting"), run `-race` if any concurrent fields were padded. Benchmark the memory-sensitive case (`bash <skill-dir>/../go-perf-workflow/scripts/bench.sh`) rather than trusting the analyzer alone.

## Evidence from the guide

Allocating 10 million structs and setting a field (`BenchmarkPoorlyAligned` vs `BenchmarkWellAligned`):

| Struct | ns/op | B/op | allocs/op |
|---|---|---|---|
| PoorlyAligned (24 B) | 20,095,621 | 240,001,029 | 1 |
| WellAligned (16 B) | 19,265,714 | 160,006,148 | 1 |

80 MB less allocated at 10M instances, and slightly faster.

False sharing: two goroutines each incrementing their own field 1,000,000 times, padded vs unpadded:

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| FalseSharing (same cache line) | 996,234 | 55 | 2 |
| NoFalseSharing (padded) | 958,180 | 58 | 2 |

Only ~3.8% faster in the guide's run (3–6% across reruns) — real but modest; only apply where the pattern actually occurs on hot paths.

## Caveats / pitfalls

- **Caveat (skill note):** padding adds bytes when no false sharing exists, and the `fieldalignment` optimal order can itself place independently-written fields on one line. Reordering and padding can conflict; handle false sharing separately with a measured pad, and use `// betteralign:ignore` (or don't fix) where field order is deliberate.
- Pointer-bytes diagnostic (`ptrdata`): `betteralign` can report fields ordered so the GC scans fewer pointer bytes (what the GC must inspect per object). Under the Green Tea GC (default in Go 1.26) marking is span-based, and a smaller ptrdata lowers scan-work estimates. Treat it as a secondary signal, not a reason to uglify APIs.
- Generics holding type parameters by value and structs with non-zero blank padding are skipped by `betteralign`.
- Measure with the actual allocation count; the 24→16 B reduction matters at millions of instances, not at dozens.

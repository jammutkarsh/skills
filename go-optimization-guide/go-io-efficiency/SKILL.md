---
name: go-io-efficiency
description: Use when Go code performs many small file/stream/socket writes or reads, shows syscall-heavy I/O overhead, or does per-item database/RPC/hash work that could be batched — bufio.Writer/Reader buffering and flush rules, buffer sizing, batching with durability/latency trade-offs. Keeps the guide's when-to-use and when-to-avoid conditions up front and bundles a benchmark script that verifies the claims on the local machine.
category: performance
---

# Go I/O efficiency: buffering and batching

Source: `docs/01-common-patterns/buffered-io.md`, `docs/01-common-patterns/batching-ops.md`; benchmarks in `docs/01-common-patterns/src/buffered-io_test.go`, `batching-ops_test.go`.

Both patterns trade latency/durability for fewer, larger operations. The guide's conditions are therefore explicit about when *not* to use them — read them first.

## Gate

Use these patterns only when measurement or inspection shows the fixed per-operation cost dominates:

- Many small `Write`/`Read` calls in a loop (file, socket, pipe, stream) → too many syscalls (`strace -c` on Linux, `go tool trace` syscall blocks, pprof `syscall.syscall`).
- Per-item external calls (DB inserts/commits, RPCs, fsync, per-call crypto/hash) with fixed overhead dominating → batching.
- Allocation/GC pressure from per-item buffers/slices → batching also cuts allocations.

Do **not** apply when the guide's "avoid" list matches (see references): immediate per-item visibility is required, durability cannot tolerate buffered data, or buffer growth is unbounded.

## Patterns

| Evidence | Pattern | Reference | Guide condition in one line |
|---|---|---|---|
| Frequent small writes/reads, syscall overhead | Buffering (`bufio`) | `references/buffering.md` | Use for frequent small I/O, syscall reduction, throughput > minimal latency; avoid when immediate/low-latency delivery matters or buffers could grow uncontrolled. |
| Per-item expensive call (I/O, RPC, DB), can trade slight latency for throughput | Batching | `references/batching.md` | Use when individual ops are expensive, fewer external calls help, some per-item latency tolerance; avoid when immediate action needed, holding data risks loss, or latency must be predictable. |

## Workflow

1. **Confirm the bottleneck**: count syscalls (`strace -c` on Linux), inspect pprof syscall time, or benchmark with the bundled demo. Verify whether the data is small/frequent or per-item calls dominate.
2. **Check the "when to avoid" list** in the reference (latency-critical? durability-critical? uncontrolled memory?).
3. **Apply the minimal pattern**: `bufio.Writer` + `Flush()`/error handling; batcher with size **and** time flush plus graceful-shutdown flush; bounded buffer.
4. **Verify**: re-run the benchmark/load test (`go-perf-workflow/scripts/bench.sh` in `go-perf-workflow`); test crash/error paths and flushing; `go test -race` for shared batchers.

## Script

`scripts/io-bench.sh` — generates a temporary Go benchmark that reproduces the guide's two headline comparisons on the local machine (unbuffered vs `bufio.Writer` 10k-line file writes; unbatched vs batched 10k-item file writes) and prints `ns/op`, `B/op`, `allocs/op`. Use it to confirm the effect before changing production code, or as an eval/demo (`-benchtime=1x` for quick runs).

## References

- `references/buffering.md` — when to buffer/not, symptom checklist, `bufio` sizing/flush rules, pooling readers/writers, evidence (10k writes: 23.7 ms → 0.38 ms), tools.
- `references/batching.md` — when to batch/not, generic batcher, flush semantics/durability, evidence (file I/O 12.8×; crypto 1.8×; allocs 50–70× lower), pitfalls.

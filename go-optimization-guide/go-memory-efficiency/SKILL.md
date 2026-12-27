---
name: go-memory-efficiency
description: Use when Go code allocates too much, is GC-bound, or someone proposes sync.Pool, slice/map preallocation, struct field alignment or cache-line padding, passing pointers to interfaces, zero-copy/mmap, GOGC/GOMEMLIMIT tuning, escape analysis, or stack allocation. Every technique here carries the guide's explicit when-to-use and when-to-avoid conditions; check them (and measure allocations) before applying any of them. Includes scripts wrapping fieldalignment/betteralign, prealloc, staticcheck and escape analysis.
category: performance
---

# Go memory efficiency: conditional patterns

Source: `docs/01-common-patterns/` — `object-pooling.md`, `mem-prealloc.md`, `fields-alignment.md`, `interface-boxing.md`, `zero-copy.md`, `gc.md`, `stack-alloc.md`, plus the C++-habits blog post (`docs/blog/posts/cpp_optimizations_can_slow_go.md`). Every reference starts with the article's own **When to use** / **When to avoid** lists.

**Rule for this skill:** read the reference's "When to use" and "When to avoid" lists *before* applying the technique, and follow them strictly. If any "avoid" condition matches the code at hand, do not apply the pattern — choose another lever or leave it. Anything marked **Caveat (skill note)** is an addition/correction beyond the article, not part of the guide's condition lists.

## Gate (from `go-perf-workflow`)

Apply a memory pattern only when a measurement or clear hot-path count points at allocation/GC cost:

- `go test -bench -benchmem` shows allocations on the hot path (`B/op`, `allocs/op`), or
- a heap/allocs profile (`inuse_space` for retained memory, `alloc_space` for allocation rate) attributes cost to the site, or
- GC CPU/pauses (`GODEBUG=gctrace=1`, pprof) are a confirmed bottleneck, or
- the structure is multiplied by large counts (millions of structs, per-request scratch objects, per-connection buffers) where the waste is obvious by inspection.

If none of these hold, leave the code idiomatic and clear.

## Choose the pattern by evidence

| What you see / need | Pattern | Reference | Article's condition in one line |
|---|---|---|---|
| Per-request scratch objects (`bytes.Buffer`, buffers, request state) allocated in hot paths; allocation-rate profile; GC churn | Object pooling (`sync.Pool`) | `references/object-pooling.md` | Use for short-lived, reusable, resettable objects with measurable allocation/GC cost; not for long-lived/shared objects or low reuse. |
| `append` growing slices in loops, maps built element by element; count known or estimable | Memory preallocation | `references/memory-preallocation.md` | Use when element count is known/predictable, in tight loops, when GC overhead matters; avoid when sizes vary wildly, over-allocation is likely, or it is premature. |
| Millions of structs / large slices of structs; memory bandwith or footprint matters; counters updated per goroutine on same cache line | Struct field alignment | `references/struct-alignment.md` | Order largest→smallest, group sizes, pad for false sharing; verify with `fieldalignment`; only meaningful at scale. |
| Large structs copied into interfaces/`any`/interface slices/functions on hot paths | Avoiding interface boxing | `references/interface-boxing.md` | Avoid boxing on hot paths and with large values; fine when abstraction matters, values are small or short-lived, or dynamic behavior is required. |
| Large byte copies in I/O paths, `mmap` questions, streaming servers | Zero-copy techniques | `references/zero-copy.md` | Beneficial for high-throughput I/O and memory-bound work; not free — aliasing discipline required; compute-bound workloads see less; mmap only zero-copy with direct page access. |
| GC CPU high, RSS approaching container limit, GOGC/GOMEMLIMIT questions, long-lived caches | GC understanding & tuning | `references/gc-tuning.md` | Reduce allocations first; tune only after profiling; GOMEMLIMIT for memory ceilings; weak refs for caches. |
| Values escaping to heap in hot small helpers, closures, globals, interfaces | Stack allocation & escape analysis | `references/stack-escape.md` | Optimize escapes on hot paths/small short-lived objects; fine to escape from constructors, when object must outlive the function, or when readability suffers. |

## Workflow

1. **Quantify the allocation cost.** `go-perf-workflow/scripts/bench.sh` (in `go-perf-workflow`) with `-benchmem`, or capture allocs/heap profiles via `go-perf-workflow/scripts/pprof-capture.sh allocs`. Compare `allocs/op` before/after as well as ns/op.
2. **Run static checks for free wins / misuse** on the package before hand-editing:

   ```bash
   scripts/memory-check.sh all ./...        # alignment + prealloc + pool misuse (auto-installs tools)
   scripts/memory-check.sh alignment ./...  # fieldalignment (check) -- betteralign when -fix is used
   scripts/memory-check.sh prealloc ./...   # prealloc -forloops (slices that could be preallocated)
   scripts/memory-check.sh pool ./...       # staticcheck SA6002 + go vet copylocks
   scripts/memory-check.sh escape ./...     # go build -gcflags=-m, filtered to escape/heap lines
   ```
3. **Open the matching reference**, confirm the article's conditions, and apply the minimal change.
4. **Verify** with the same benchmark/profile; run `go test -race ./...` for anything shared/pooled; revert if unmeasured.

## Toolbelt

| Tool | Purpose | Install |
|---|---|---|
| `fieldalignment` | finds structs whose field order wastes size/pointer bytes | `go install golang.org/x/tools/go/analysis/passes/fieldalignment/cmd/fieldalignment@latest` |
| `betteralign` | drop-in replacement, can rewrite safely (`-apply`), preserves comments | `go install github.com/dkorunic/betteralign/cmd/betteralign@latest` |
| `prealloc -forloops` | reports slices that could be preallocated | `go install github.com/alexkohler/prealloc@latest` — **Caveat:** v1.1.0 built with older `x/tools` fails on Go 1.27 (`package "fmt" without types`); `memory-check.sh` builds it with current `x/tools` automatically |
| `staticcheck` | `SA6002` non-pointer `sync.Pool` values, plus context/concurrency checks | `go install honnef.co/go/tools/cmd/staticcheck@latest` |
| `go vet` (`copylocks`, `atomic`) | lock copies / atomic misuse | bundled with Go |
| `go build -gcflags=-m` | escape analysis diagnostics | bundled with Go |
| `benchstat` | statistical benchmark comparison | `go install golang.org/x/perf/cmd/benchstat@latest` |
| `GODEBUG=gctrace=1`, `go tool pprof`, `go tool trace` | GC/heap/scheduler evidence | bundled with Go |

`scripts/memory-check.sh` prefers its own tool cache (`${GOPERF_TOOLS_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/goperf-tools/bin}`) and installs missing tools there with the current `x/tools` (older system-wide copies can fail against newer Go export data); it falls back to `PATH`, `$(go env GOPATH)/bin` and `~/.local/bin` when installing is disabled (`GOPERF_NO_INSTALL=1`).

## References

- `references/object-pooling.md` — `sync.Pool`: conditions, reset/ownership rules, benchmark evidence (≈20× on 4 KB buffers).
- `references/memory-preallocation.md` — slice/map capacity: conditions, growth behaviour, over-allocation trap (C++ blog), benchmark evidence, `prealloc`/`makezero`.
- `references/struct-alignment.md` — padding rules, false sharing, evidence (24 B → 16 B; 3–6% false-sharing gain), `fieldalignment`/`betteralign` caveats.
- `references/interface-boxing.md` — when boxing is fine vs costly, evidence (~19% slice, ~11% call), pointer/generic alternatives.
- `references/zero-copy.md` — slicing, `io.CopyBuffer`, mmap reality check (`ReadAt` vs direct pages), evidence table, aliasing rules.
- `references/gc-tuning.md` — how Go's GC works, GOGC vs GOMEMLIMIT, `GOGC=off` conditions, weak pointers (Go 1.24+), strategy order.
- `references/stack-escape.md` — escape causes, `-gcflags=-m`, evidence (0.26 ns vs 10.55 ns forced escape), when to leave escapes alone.

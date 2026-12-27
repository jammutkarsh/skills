---
name: go-build-and-versions
description: Use when choosing Go build/linker flags (-gcflags, -ldflags="-s -w", static linking, netgo, build tags, -X version injection) or when evaluating how a Go version upgrade changes performance (tracked Go 1.24–1.27 findings such as faster map/swiss-table ops, TLS handshake gains, and the Go 1.27 encoding/json encode regression vs decode speedup). Distinguishes size/debug flags from actual runtime speedups and bundles scripts to measure binary size and JSON performance on the local toolchain.
category: performance
---

# Go build flags and Go-version performance

Sources: `docs/01-common-patterns/comp-flags.md`; `docs/03-version-tracking/index.md`; `docs/blog/posts/goperf-measurements.md`.

Two separate questions:

1. **Build flags** (`-ldflags`, `-gcflags`, cross-compile, build tags, static linking): mostly about binary size, portability, debugging and build metadata — **not** runtime speedups (with the exception of disabling optimizations only for debugging, and using `netgo` for static binaries).
2. **Go version performance**: Go releases change runtime/stdlib performance in both directions. The guide tracks 76 synthetic benchmarks across Go 1.24–1.27 on three platforms; use the findings as directional signals and re-measure for your workload.

## When to use build flags (from the guide)

- **Reducing binary size** for minimal containers or embedded systems (`-ldflags="-s -w"`).
- **Building for a specific architecture/OS** (`GOOS`/`GOARCH`).
- **Removing debug information for release builds** (with the trade-offs below).
- **Disabling optimizations temporarily for easier debugging** (`-gcflags="all=-N -l"` with Delve).
- **Static linking** for `scratch`/`distroless` containers when using CGO (with static `.a` libs + `netgo`).
- **Injecting build-time variables** (`-ldflags="-X main.version=..."`).
- **Conditional compilation** with build tags (`//go:build debug`).

Do **not** treat `-ldflags="-s -w"` as a performance optimization, and do **not** ship `-gcflags="all=-N -l"`.

## When a Go upgrade question applies

- When planning/after upgrading Go toolchain versions, comparing microbenchmark-sensitive services (JSON, maps, crypto, GC-heavy allocation workloads, TLS-heavy servers).
- When a hot path's performance depends on stdlib/runtime behavior that changed between releases.
- Not a deployment decision on its own: the tracking data is synthetic (`GOMAXPROCS=4`, loopback networking, specific EC2 instances); verify with your own benchmark/load test (`go-perf-workflow/references/benchmarking.md`).

## Scripts

- `scripts/binsize.sh [package]` — builds the package twice (default vs `-ldflags="-s -w"`), reports binary sizes and percent saved, and shows the flags used; use it to quantify container-size changes (and remember the symbolization trade-off).
- `scripts/json-bench.sh` — benchmarks `encoding/json` v1 Marshal/Unmarshal (and `encoding/json/v2` when available on the toolchain) for small/medium payloads on the local Go version; useful for checking the Go 1.27 encode regression on your machine.
- `go-perf-workflow/scripts/bench.sh` — general benchmark runner/benchstat compare.
- Reproduce version tracking: `perf-tracking/README.md` (`tools/collect_benchmarks.py`, `tools/benchexport`), data under `docs/03-version-tracking/data/`.

## References

- `references/compiler-flags.md` — every flag in the guide with purpose, commands, caveats (stripping symbols vs pprof/Delve, static builds, netgo, build tags, `-X` injection).
- `references/version-performance.md` — the guide's measurement methodology and reliability classes, Go 1.24–1.27 findings and what to do about them (especially Go 1.27 JSON encode).

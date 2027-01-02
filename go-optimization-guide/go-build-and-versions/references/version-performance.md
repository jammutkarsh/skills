# Go version performance tracking (Go 1.24 – 1.27 snapshot)

Sources (upstream guide repo): `docs/03-version-tracking/index.md`, `docs/blog/posts/goperf-measurements.md`, `perf-tracking/README.md`, data in `docs/03-version-tracking/data/`.

## What this is

The guide tracks **76 benchmarks** across four packages — `core` (5: allocation patterns), `runtime` (~20: GC, Swiss maps, sync primitives, goroutines, stack growth), `stdlib` (~25: JSON, AES/SHA/RSA, I/O, regexp, binary encoding), `networking` (~21: TCP setup/throughput, TLS handshake/resume, HTTP/2) — across **Go 1.24, 1.25, 1.26, 1.27** on:

| Platform | Machine | Go versions |
|---|---|---|
| Linux amd64 | EC2 `c6i.xlarge` (Intel Ice Lake) | 1.24–1.27 |
| Linux arm64 | EC2 `c7g.xlarge` (AWS Graviton3) | 1.24–1.27 |
| macOS arm64 | Apple Silicon (local) | 1.24–1.27 |

### Methodology (why the deltas can be trusted — and their limits)

- `testing` benchmarks using `b.Loop()` (Go 1.24+); exported with `benchexport` (mean, stddev, CV, reliability).
- EC2 controls: CPU governor `performance`, Turbo Boost disabled, deep C-states disabled, page cache dropped, benchmarks pinned to cores 2–3 (`taskset`); pre-run checks (load average < 2, CPU temp < 75 °C, available memory > 1 GB); 3 warm-up iterations (1 s) discarded; **20 iterations × 3 s** per benchmark; benchmarks with CV > 15% re-run with 30 iterations (up to twice) and marked unstable if still noisy.
- **Reliability classification** (worst CV across Go versions): **reliable < 5%**, **noisy 5–15%**, **unstable > 15%**. Platform reliability: Linux amd64 59/76 reliable (7 unstable, e.g. `BenchmarkTCPConnect/Parallel` at 34.9% CV, `BenchmarkRSAKeyGen/Bits4096` at 33.7%); Linux arm64 72/76; macOS arm64 73/76.
- All Go versions run sequentially on the same instance; cross-version deltas reflect runtime/stdlib differences only.
- **Limits (read before acting):** synthetic, isolated workloads; `GOMAXPROCS=4`; loopback networking; amd64 data is Intel Ice Lake only (AMD Zen differs, AVX-512/AES-NI differences); 32/64-core production sees different GC pause distributions/scheduler contention. The author: *"These are synthetic benchmarks… Use this data as a directional signal, not a deployment decision."* Delta below ~3% is typically within noise.

## Findings by version

### Go 1.24
- **Swiss Tables hash map implementation**: faster map insertions and lookups across all map sizes.

### Go 1.25
- **TLS handshake throughput**: cumulative **~58% improvement since Go 1.23** (TLS 1.3 fast path).

### Go 1.26
- **Small allocation specialization**: measurable reduction in allocation latency for sub-32-byte objects.
- **`io.ReadAll`**: ~2× throughput improvement on large reads.
- **RSA-4096 key generation**: ~3× faster.

### Go 1.27 (the release with a regression to watch)
- **`encoding/json` decoding: 25–42% faster**, allocations cut from 11 → 4 (small payloads) and 28 → 14 (medium).
- **`encoding/json` encoding: 48–51% slower**, with one extra allocation per call (2 → 3 small, 5 → 6 with escaping). Reason: in this release the v1 package is implemented on top of `encoding/json/v2`; the compatibility layer costs more on the marshal path than it saves. Guide advice: *"If you encode JSON in a hot path, measure before upgrading — and consider calling `encoding/json/v2` directly."* **Caveat (skill note):** in `json-bench.sh` on Go 1.27.5 (Apple M3), calling v2 directly recovered little of the loss (small 104 → 214 ns on v1, 171 ns on v2; medium 784 → 1141 ns, 1099 ns). Building with `GOEXPERIMENT=nojsonv2` restores the old v1 implementation and its encode speed, but also its slower decode; treat it as a stopgap that a later release may remove.
- **`encoding/binary`**: 15–20% faster across `Append`, `Encode`, legacy `Write`.
- **GC**: many small objects 18–20% faster; overall GC throughput 7–11% faster.
- **`sync.Map`**: 8–16% faster on single-threaded and parallel access.
- Why the JSON numbers are trustworthy: the only findings corroborated by allocation counts (`B/op`, `allocs/op`) changing identically on all three platforms — a deterministic signal; timing deltas on the two controlled platforms agree within a few percent.

## When to use these findings

- **Planning a Go upgrade**: check whether your hot paths depend on changed stdlib areas (maps, JSON, binary, TLS, GC-small-objects). For JSON marshal-heavy services on Go 1.27, benchmark three ways: v1, `encoding/json/v2` directly, and `GOEXPERIMENT=nojsonv2` (`bash <skill-dir>/scripts/json-bench.sh` covers the first two; prefix it with `GOEXPERIMENT=nojsonv2` for the third).
- **Arguing for an upgrade** (e.g. TLS handshake-heavy services for 1.25, map/GC-heavy workloads for 1.24/1.26).
- **Not** for micro-tuning decisions: don't pin an old Go version based on one synthetic delta without measuring your own workload.

## Verify on your machine

```bash
bash <skill-dir>/scripts/json-bench.sh                    # encoding/json v1 vs v2 (when available) Marshal/Unmarshal, small/medium payloads
bash <skill-dir>/scripts/binsize.sh ./cmd/app             # unrelated but same skill: size impact of strip flags
go version                               # note the toolchain
```

- Run your own representative benchmarks before/after the upgrade (`bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -c old new`), plus a load test.
- Full reproduction, in a clone of the upstream guide repo: `perf-tracking/` — `tools/install-tools.sh`, `tools/setup-go-versions.sh install 1.24.0`, `tools/collect_benchmarks.py 1.24 1.25 1.26 --progress`, `tools/benchexport` → `docs/03-version-tracking/data/<platform>/`. See `perf-tracking/README.md`.
- Current data/visualization: the upstream guide's interactive comparison tool (`docs/03-version-tracking/interactive.html`, `docs/03-version-tracking/data/<platform>/index.json`) — check it for newer releases/updated numbers beyond this snapshot.

## Caveats / pitfalls

- **Caveat (skill note):** this snapshot reflects the guide as of the cloned revision (Go 1.27 data). Go 1.28+ findings, fixed regressions (e.g. JSON encode may be improved in a later release or by calling v2 directly) are not included — check the live guide or `perf-tracking` output.
- **Caveat (skill note):** alloc-count deltas are deterministic and therefore more reliable than timing deltas; a timing-only 3–5% change labelled noisy should not drive decisions.
- **Caveat (skill note):** `encoding/json/v2` may have different behavior/API semantics from v1 (e.g. handling of invalid UTF-8, duplicate keys, case sensitivity) — test output compatibility before switching.
- Don't compare numbers across different benchmark runs/platforms loosely; use the reliability and CV labels and reproduce locally for anything that matters.

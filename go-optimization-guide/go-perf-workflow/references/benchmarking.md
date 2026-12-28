# Benchmarking and load testing (evidence before optimization)

Source articles (upstream guide repo): `docs/02-networking/bench-and-load.md`, `docs/blog/posts/goperf-measurements.md`, `docs/03-version-tracking/index.md`.

## When to benchmark / load test

- Before changing anything: "Optimization without a baseline is just guesswork."
- When a change claims a performance win: measure before and after under the **same** conditions.
- After the change, as a feedback loop in CI/CD (microbenchmarks + load tests), to catch regressions early.
- When deciding whether a documented delta (e.g. a Go upgrade) matters for your workload.

Do not cite a single benchmark run as proof: one run "means little in isolation", and synthetic numbers do not transfer to production without profiling your own code.

## Microbenchmark hygiene (Go)

- Use `b.Loop()` (Go 1.24+) instead of the old `for i := 0; i < b.N; i++` pattern for new benchmarks — it keeps values alive and prevents compiler optimizations from hiding the work. The guide's own benchmark files use `b.Loop()`.
- Always report allocations: `go test -run '^$' -bench . -benchmem`.
- Run repeats (`-count=10`; `benchstat` needs at least 6 for a confidence interval) and compare distributions, not one number. Use `benchstat` (`golang.org/x/perf/cmd/benchstat`) for mean/± delta.
- Watch for measurement artefacts:
  - **Dead-code elimination**: assign results to a package-level sink or return them; don't benchmark a value the compiler can drop.
  - **Harness escapes**: the stack-allocation article shows `BenchmarkHeapAlloc` allocating 0 B/op because the returned pointer never escapes in that harness; force a real escape (global sink) to measure the heap path (upstream guide repo: `docs/01-common-patterns/src/stack-alloc_test.go`).
  - **Warm-up effects**: pools, maps and buffers grow on first use; amortize or reset properly.
  - **Sub-benchmarks** for sizes: throughput is non-linear in payload size (`b.Run("64KB", ...)` etc.).
- Pin the comparison: same machine, same Go version, no concurrent heavy jobs, same `-cpu`/`-benchtime`. Use `go test -bench` with the pattern and package rather than whole-repo runs.
- For parallel/concurrent patterns (false sharing, atomic vs mutex, pools) run `-cpu=1,NumCPU` and parallel benchmarks (`b.RunParallel`) so contention shows up.
- Treat small deltas cautiously: the guide's measurement pipeline classifies benchmarks by coefficient of variation (CV): **reliable < 5%**, **noisy 5–15%**, **unstable > 15%** (worst CV across Go versions). A 3% delta on a noisy benchmark is not a result. Pprof/trace and alloc counts corroborate timing claims (e.g. the Go 1.27 JSON deltas were confirmed by identical alloc-count changes on all platforms).

### Commands

```bash
# raw run + stats
go test -run '^$' -bench 'BenchmarkAppend' -benchmem -count=10 ./...

# save two runs and compare
go test -run '^$' -bench . -benchmem -count=10 ./... > old.txt
# ... change code ...
go test -run '^$' -bench . -benchmem -count=10 ./... > new.txt
benchstat old.txt new.txt

# Multiple samples per file (benchstat compares distributions)
benchstat -alpha 0.05 old.txt new.txt
```

Or use the bundled helper:

```bash
bash <skill-dir>/scripts/bench.sh -b 'BenchmarkAppend' -n 10 -o /tmp/old.txt ./mypkg
bash <skill-dir>/scripts/bench.sh -b 'BenchmarkAppend' -n 10 -o /tmp/new.txt ./mypkg
bash <skill-dir>/scripts/bench.sh -c /tmp/old.txt /tmp/new.txt
```

## The guide's measurement methodology (what makes a number trustworthy)

From `goperf-measurements.md` / `03-version-tracking`:

- **Hardware controls**: EC2 `c6i.xlarge` (Intel Ice Lake, amd64) and `c7g.xlarge` (Graviton3, arm64); macOS arm64 collected locally on Apple Silicon. Linux runs: CPU governor locked to `performance`, Turbo Boost disabled, deep C-states disabled, page cache dropped, benchmark pinned to cores 2–3 via `taskset`; pre-run check on load average (< 2.0), CPU temperature (< 75 °C), available memory (> 1 GB).
- **Runs**: 3 warm-up iterations discarded; 20 iterations × 3 s benchtime per benchmark; mean, stddev, CV computed; anything with CV > 15% is re-run with 30 iterations (up to twice) and still recorded as unstable if it stays noisy.
- **Limits**: synthetic, isolated, `GOMAXPROCS=4`, loopback networking, Intel-only amd64. Production has different GC pressure, payload sizes, concurrency and hardware.
- **Reproduce it yourself**: `perf-tracking/` in the upstream guide repo (`perf-tracking/README.md`, `tools/collect_benchmarks.py`, `tools/benchexport`) collects and exports the data. Use it if you need version-specific numbers for your platform.

## Load testing networked Go apps

Use load tests for the macro view; microbenchmarks do not show connection handling, queueing, GC under traffic, or tail latency.

| Tool | Focus | Scriptable | Metrics | Use when |
|---|---|---|---|---|
| `vegeta` | constant-rate load generation | composable, no scripting | high (histogram, percentiles) | You need a consistent RPS (e.g. 100 req/s for 60 s), latency degradation under controlled pressure, structured output for profiling, CI benchmarking |
| `wrk` | max-throughput stress | Lua | medium | Exploring upper-bound throughput, raw fast load, profiling at high concurrency (e.g. 10k connections) |
| `k6` | scenario-based simulation | JavaScript | high (VU metrics, thresholds, dashboards) | Modelling real user flows (login → API call → wait → logout), CI/CD performance tests, thresholds/pacing |

The guide's demo app for these tests exposes `/fast`, `/slow`, `/gc` and `net/http/pprof` on `localhost:6060` (upstream guide repo: `docs/02-networking/src/net-app.go`).

```bash
# vegeta — constant rate, percentiles, histogram
go install github.com/tsenart/vegeta/v12@latest
echo "GET http://localhost:8080/slow" > targets.txt
vegeta attack -rate=100 -duration=30s -targets=targets.txt | tee results.bin | vegeta report
vegeta report -type='hist[0,10ms,50ms,100ms,200ms,500ms,1s]' < results.bin

# vegeta — mixed endpoints (round-robin by listing both targets, or weighted by separate runs merged with `vegeta encode a.bin b.bin > combined.bin`)
cat > targets.txt <<EOF
GET http://localhost:8080/fast
GET http://localhost:8080/slow
EOF
vegeta attack -rate=50 -duration=30s -targets=targets.txt | tee mixed.bin | vegeta report -type='hist[0,50ms,100ms,200ms,500ms,1s,2s]'

# wrk — upper-bound throughput
wrk -t4 -c100 -d30s http://localhost:8080/fast

# k6 — staged scenario
k6 run script.js   # stages: ramp to 50 VUs over 10s, hold 30s, ramp down 10s; http.get + sleep(1)
```

Read: mean alone hides tail latency — look at p95/p99/max and status codes/error set. For constant-rate tests, compare throughput and latency at the *same* rate before/after, not max throughput only.

## Before/after checklist

1. Save baseline (`old.txt` / load-test `results.bin`).
2. Change one thing.
3. Re-run identical command/workload; verify system state is comparable.
4. Compare with `benchstat` / `vegeta report`; check allocations (`B/op`, `allocs/op`) and p95/p99, not just ns/op.
5. Profile again if the win is real but the mechanism differs from expectation.
6. If the delta is within noise, run more iterations or revert.

## Tool cache / scripts

- `bash <skill-dir>/scripts/bench.sh` installs `benchstat` on demand into `${XDG_CACHE_HOME:-~/.cache}/goperf-tools/<go version>/bin` when missing (`GOPERF_NO_INSTALL=1` disables that).
- Load testers (`vegeta`, `wrk`, `k6`) are external binaries; install with the commands above or use `bash <skill-dir>/../go-network-performance/scripts/loadtest.sh` which picks whichever is available.

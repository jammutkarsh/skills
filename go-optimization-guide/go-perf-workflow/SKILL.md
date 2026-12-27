---
name: go-perf-workflow
description: Use when optimizing or reviewing Go code, services, or benchmarks for performance — when a Go service is slow, burns CPU, allocates too much, has GC pauses, high tail latency, or when deciding whether a Go optimization pattern (sync.Pool, preallocation, atomics, worker pools, buffering, batching, zero-copy, HTTP/Transport tuning) is justified. Start here for any Go performance question: establishes the measure → profile → change one → verify loop, the evidence required before applying a pattern, folklore traps, and which domain skill to read next.
category: performance
---

# Go performance workflow (start here)

Source: **Go Optimization Guide** — goperf.dev / `astavonin/go-optimization-guide`
(`docs/01-common-patterns`, `docs/02-networking`, `docs/03-version-tracking`).

The guide's premise: *"No folklore. No 'best practices' without numbers."* and *"If there's no observable impact, it doesn't belong here."* A performance pattern is justified only by evidence from the workload in front of you — not by reputation.

This skill is the hub. It defines the loop, the gate, and routes to the domain skills that hold the conditional playbooks:

| Skill | Covers |
|---|---|
| `go-memory-efficiency` | Object pooling, memory preallocation, struct field alignment / false sharing, interface boxing, zero-copy & mmap, GC tuning (GOGC/GOMEMLIMIT/weak), stack allocation & escape analysis |
| `go-concurrency-efficiency` | Worker pools, atomics vs mutexes, lazy initialization, immutable data sharing, context |
| `go-io-efficiency` | Buffering (bufio) and batching operations |
| `go-network-performance` | net/http & net.Conn tuning, 10K+ connections, scheduler/GOMAXPROCS, backpressure/load shedding/circuit breakers, long-lived connection leaks, TCP/HTTP2/gRPC/QUIC, socket options, DNS, TLS, connection observability |
| `go-build-and-versions` | Compiler/linker flags, static builds, Go 1.24–1.27 performance deltas |

## The gate: when optimizing is justified

Apply a pattern only when **all** of these hold. If any fails, stop, or go get the missing evidence first.

1. **It is on a hot path under realistic load.** The guide is written for services "running real systems… under sustained traffic"; toy code "feels unnecessary". A micro-optimization in a cold path is complexity with no payoff.
2. **Something measured points at it.** A benchmark (`ns/op`, `B/op`, `allocs/op`), CPU or heap profile, execution trace, load test, or production metric identifies the cost. The guide's tuning advice repeats this for GC, escape analysis, preallocation and sockets: *profile first, change incrementally, verify impact.*
3. **The pattern's own conditions are met.** Every reference under the domain skills begins with the guide's **When to use** and **When to avoid** lists for that technique. Read them before applying the technique, and follow them strictly: a "when to avoid" match vetoes the pattern even if it looks tempting.
4. **The win is bigger than noise and the cost.** Check the delta with repeats/benchstat or a load test. Weigh it against readability, lifecycle/aliasing risk, durability, and maintenance — patterns like `sync.Pool`, zero-copy and custom batching add real bug surface.
5. **You can verify the result in the same conditions.** Re-run the benchmark/load test/profiles after the change, and check the dimensions you did not optimize (latency vs throughput, memory vs CPU) did not regress.

Do **not** apply a pattern when: the code is not hot; there is no benchmark or profile; the reference's "avoid" list matches; the gain is within run-to-run noise (in the guide's data ±5–15% variance is common on synthetic benchmarks — see `references/benchmarking.md`); or it trades away correctness, durability, or clear ownership to save a little work.

## Workflow

1. **State the goal and workload shape.** Latency (p50/p99) or throughput? Memory ceiling or GC CPU? Startup? Binary size? Note the regime: CPU-bound vs I/O-bound vs allocation-bound, steady vs bursty, short-lived vs long-lived connections, Go version, OS/arch, container limits. Different patterns trade these against each other (buffering/batching favour throughput over latency; immutability favours reads over update cost; pooling favours allocation rate over lifecycle simplicity).
2. **Baseline.** Micro: `go test -bench` with `-benchmem`, multiple runs, `benchstat` (`scripts/bench.sh`). Macro: load test with `vegeta` (constant rate, percentiles), `wrk` (max throughput) or `k6` (scenarios) before optimizing anything (`references/benchmarking.md`). Production: CPU/heap/GC metrics and p99.
3. **Profile to find the cost.** CPU, heap (`inuse_space` vs `alloc_space`), allocs, goroutine, mutex/block, execution trace. `scripts/pprof-capture.sh` grabs the common pprof endpoints and prints `-top`. See `references/profiling.md` for what each profile tells you.
4. **Pick one lever from the matching domain skill.** Match the evidence (and the reference's "when to use" list) to a technique. Do not stack several speculative changes at once — you will not know which helped.
5. **Implement the minimal change** following the "How" section of the reference, including its required resets, copies, flushes, deadlines, or error handling.
6. **Verify.** Re-run the same benchmark/load test with the same settings; compare with `benchstat` (`scripts/bench.sh -c old.txt new.txt`). For concurrency changes run `-race`. For networking, re-profile under load. Check side effects (allocations moved, latency tail, RSS, error rate).
7. **Keep or revert.** If the evidence does not show a win, revert. If you keep it, record the measured before/after and the Go version/hardware it was measured on.

## Routing: evidence → skill

| Evidence / symptom | Go to |
|---|---|
| High `allocs/op`, alloc_space flame graph, GC CPU, sawtooth RSS, hot `runtime.mallocgc` / `runtime.convT2E` | `go-memory-efficiency/references/{interface-boxing,object-pooling,memory-preallocation,stack-escape,gc-tuning,zero-copy}.md` |
| Large slices of structs, memory-bandwidth bound, per-goroutine counters on the same cache line | `go-memory-efficiency` → `go-memory-efficiency/references/struct-alignment.md` (run `scripts/memory-check.sh alignment`) |
| GC pacing, container OOM risk, `GOMEMLIMIT`/`GOGC` questions, long-lived caches | `go-memory-efficiency` → `go-memory-efficiency/references/gc-tuning.md` |
| Unbounded goroutines, scheduler overhead, worker-pool sizing, atomic vs mutex contention, `sync.Once`, lock-free config reads, context cancellation | `go-concurrency-efficiency` |
| Thousands of small write/read syscalls, unbuffered file/stream I/O, per-item DB/RPC/fsync cost | `go-io-efficiency` |
| HTTP client/server latency, connection churn, timeouts, 10K+ connections, overload, slow clients, socket options, DNS, TLS, protocol choice, `GOMAXPROCS` | `go-network-performance` |
| Binary size, build flags, static linking, Go upgrade performance changes (JSON etc.) | `go-build-and-versions` |

## Reviewing Go code for performance

Use `references/review-checklist.md`: each item is a conditional trigger (symptom in code → candidate pattern → evidence to require → tool/script to run). Report findings as hypotheses needing measurement, not as mandates. When you review without profile data, say what to measure rather than prescribing speculative rewrites.

## Before trusting any number (including the guide's)

- The guide's numbers are **synthetic microbenchmarks** measured on specific machines (Apple M-series, EC2 `c5/c6i/c7g`) at specific Go versions. The author's own measurement note says use them as a *directional signal*, not a deployment decision. Magnitudes change across Go versions, hardware and workloads.
- A `-bench` result is only meaningful with `-benchmem`, enough iterations, repeats and `benchstat`; guard against dead-code elimination and hidden escapes in the harness (see `stack-escape.md` for a benchmark where the "heap" case did not allocate at all).
- Check the Go version: `go version`. Advice tied to old versions is flagged in the references (e.g. typed atomics, `sync.OnceValue`, `weak`, `b.Loop`, JSON changes in Go 1.27, TLS fields that are deprecated/no-ops now).
- Where a reference disagrees with the guide's article text, it is marked **Caveat (skill note)** and explains why. The article's "when to use/avoid" lists are kept as written.

## Scripts

Run from this skill's directory (or with its path):

- `scripts/bench.sh` — run `go test -bench` with `-benchmem` and repeats, save raw output, summarize with `benchstat`; `bench.sh -c old.txt new.txt` compares two saved runs. Installs `benchstat` to a tool cache if missing.
- `scripts/pprof-capture.sh` — capture CPU/heap/alloc/goroutine/block/mutex/trace from a `net/http/pprof` endpoint and print the top entries or the next command.

## References

- `references/benchmarking.md` — microbenchmark hygiene, the guide's EC2 measurement methodology and variance/reliability classes, load-test tool selection (vegeta/wrk/k6) and commands, feedback loop.
- `references/profiling.md` — pprof endpoints and views, what to look for in CPU/heap/trace, `GODEBUG` diagnostics (`gctrace`, `schedtrace`, `netdns`, `netpoll`), escape analysis, `fieldalignment`.
- `references/review-checklist.md` — conditional code-review triggers for every pattern, tooling table, and known guide claims that need care (races/sketch code, stale APIs, wrong defaults).

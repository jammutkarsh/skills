---
name: go-perf-workflow
description: "Use when a Go service or program is slow, burns CPU, allocates or GCs too much, or has high latency, or when asked to optimize, benchmark, profile (pprof) or performance-review Go, or to apply optimizations across a codebase. Start here when the cause is not yet known."
category: performance
---

# Go performance workflow (start here)

Distilled from the Go Optimization Guide (goperf.dev). A pattern is justified by evidence from this workload, not by reputation.

## Gate

Apply a pattern only when all hold; otherwise stop or collect the missing evidence.

1. The code is hot under realistic load.
2. A benchmark, profile, trace, load test or production metric points at it.
3. The pattern's **When to use** conditions hold and no **When to avoid** condition matches (top of its reference). An "avoid" match is a veto.
4. The gain exceeds run-to-run noise (often ±5–15%) and is worth the complexity and aliasing, lifecycle or durability risk.
5. It can be re-measured the same way.

## Loop

1. State the goal (p50/p99, throughput, memory, binary size) and regime (CPU-, I/O- or allocation-bound; Go version; container limits).
2. Baseline with repeats: `bench.sh` for code, a load test for services.
3. Profile to locate the cost.
4. Change one thing, following the reference's resets, copies, flushes and error handling.
5. Re-measure; `-race` for concurrency changes; check latency tail and RSS did not regress.
6. No measured win: revert. Otherwise record before/after, Go version and hardware.

Without profile data, report hypotheses and what to measure, not rewrites.

## Routing

Reference files are `<skill-dir>/../<skill>/references/<name>.md`; `<skill-dir>` is the directory holding this file.

| Evidence / task | Skill: references |
|---|---|
| Reviewing a change without profiles | this skill: `review-checklist` (also lists known guide errors) |
| Benchmarks, load testing, noise | this skill: `benchmarking` |
| pprof, trace, `GODEBUG`, escape output | this skill: `profiling` |
| `allocs/op`, `mallocgc`, GC CPU, RSS, struct size | `go-memory-efficiency`: `object-pooling`, `memory-preallocation`, `struct-alignment`, `interface-boxing`, `zero-copy`, `gc-tuning`, `stack-escape` |
| Goroutine growth, lock contention, once-init, context | `go-concurrency-efficiency`: `worker-pools`, `atomics-vs-locks`, `lazy-init`, `immutable-sharing`, `context` |
| Many small writes/reads, per-item calls | `go-io-efficiency`: `buffering`, `batching` |
| HTTP, connections, overload, protocols, sockets, DNS, TLS, `GOMAXPROCS` | `go-network-performance`: `http-client-server`, `connections-at-scale`, `resilience`, `long-lived-connections`, `protocols`, `sockets-dns-tls`, `observability` |
| Build flags, Go upgrades | `go-build-and-versions`: `compiler-flags`, `version-performance` |

## Scripts

Run from the user's project root (not the skill directory):

```bash
bash <skill-dir>/scripts/bench.sh ./pkg                        # -benchmem, 10 runs, benchstat; prints the saved file
bash <skill-dir>/scripts/bench.sh -c old.txt new.txt           # compare two runs
bash <skill-dir>/scripts/pprof-capture.sh cpu http://localhost:6060 30   # cpu|heap|allocs|goroutine|block|mutex|trace
```

The guide's numbers are synthetic microbenchmarks on specific hardware and Go versions: directional only.

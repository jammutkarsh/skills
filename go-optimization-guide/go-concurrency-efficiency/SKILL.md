---
name: go-concurrency-efficiency
description: "Use when writing or reviewing Go concurrency: unbounded goroutines, worker pools, errgroup, atomics vs mutexes, sync.Once/OnceValue lazy init, atomic.Pointer config snapshots, or context.WithTimeout/WithCancel/WithValue (lost cancel funcs, context keys)."
category: performance
---

# Go concurrency efficiency

## Gate

Act only on evidence: scheduler trace or pprof showing contention or goroutine growth, unbounded per-request spawning, or a correctness bug (missing cancel or deadline, leak, unsynchronized data, racy init). Then check the reference's **When to use** and **When to avoid** lists; an "avoid" match is a veto.

## Routing

| Need | Reference |
|---|---|
| Cap concurrency to protect CPU, DB or FDs; pool sizing | `references/worker-pools.md` |
| Hot counter, flag or pointer; lock contention | `references/atomics-vs-locks.md` |
| Expensive or optional init, exactly once | `references/lazy-init.md` |
| Read-mostly config or routing table shared by many goroutines | `references/immutable-sharing.md` |
| Deadlines, cancellation, request values, shutdown | `references/context.md` |

## Scripts

Run from the user's project root (not the skill directory); `<skill-dir>` is the directory holding this file.

```bash
bash <skill-dir>/scripts/concurrency-check.sh static ./...   # vet atomic/copylocks/lostcancel + staticcheck SA6002,SA1029,SA1012,SA2000,SA2003
bash <skill-dir>/scripts/concurrency-check.sh race ./...     # go test -race
bash <skill-dir>/scripts/concurrency-check.sh all ./...
bash <skill-dir>/scripts/sched-trace.sh <cmd> [args...]      # GODEBUG scheduler trace
bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh mutex http://localhost:6060   # or block
```

Block and mutex profiles are empty unless the program calls `runtime.SetBlockProfileRate` or `runtime.SetMutexProfileFraction`.

## Verify

Every change to atomics, shared data, lazy init, pools or workers needs `go test -race`. Check goroutine leaks with `go.uber.org/goleak` (`goleak.VerifyTestMain(m)`).

---
name: go-concurrency-efficiency
description: Use when tuning Go concurrency or synchronization — unbounded goroutines or worker-pool sizing, atomic operations vs mutexes, lazy initialization with sync.Once/OnceValue, sharing immutable config with atomic.Pointer, or context deadlines/cancellation/value passing. Each pattern keeps the guide's explicit when-to-use and when-to-avoid conditions; check them and verify with -race, goleak, runtime/trace and benchmarks. Includes a script that runs the matching vet/staticcheck/race checks.
category: performance
---

# Go concurrency efficiency: conditional patterns

Source: `docs/01-common-patterns/` — `worker-pool.md`, `atomic-ops.md`, `lazy-init.md`, `immutable-data.md`, `context.md`; blog: `docs/blog/posts/atomic_init.md`.

**Rule for this skill:** read the reference's **When to use** and **When to avoid** lists (taken from the guide articles) before applying the pattern, and follow them strictly. If an "avoid" condition matches, do not apply it. Items marked **Caveat (skill note)** are corrections/additions beyond the guide.

## Gate

Concurrency changes are as much about correctness as speed. Confirm with evidence:

- `GODEBUG=schedtrace=1000` / `runtime/trace` / pprof show scheduler overhead, lock contention, or excessive goroutine growth, **or**
- the code has an unbounded concurrency/resource risk (one goroutine or one new object per incoming request with no cap), **or**
- there is a correctness/resource-lifecycle bug (missing deadlines/cancel, leaked goroutines, data sharing without synchronization, racy init).

For every change: `go test -race ./...`, and for goroutine hygiene use `go.uber.org/goleak` in tests (`goleak.VerifyTestMain(m)`).

## Choose the pattern

| Need / evidence | Pattern | Reference | Guide condition in one line |
|---|---|---|---|
| Unbounded task spawning, need to cap concurrency to protect CPU/DB/FDs, uniform tasks from a queue | Worker pool | `references/worker-pools.md` | Use when workload is unbounded/high volume, unbounded concurrency risks saturation, need predictable parallelism, tasks uniform & queue-friendly; avoid for immediate-latency tasks, low load, small bounded work. |
| Hot single-word counter/flag/pointer; lock overhead or contention | Atomics vs locks | `references/atomics-vs-locks.md` | Atomics shine for simple high-frequency counters/flags/coordination; mutexes for complex multi-step state and invariants. |
| Expensive setup that may never be needed; exactly-once init under concurrency | Lazy initialization | `references/lazy-init.md` | Use for costly/I/O init, startup/memory efficiency, optional resources, run-once guarantee (`sync.Once`/`OnceValue`/`OnceValues`). |
| Read-mostly config/routing table/flags shared across goroutines; RWMutex read contention | Immutable data sharing | `references/immutable-sharing.md` | Ideal for read-heavy/write-light data, lock-free safety, tolerance for eventual consistency; not for frequent or transactional updates. |
| Cancellation/deadlines, request-scoped metadata, worker shutdown, graceful CLI exit, streaming | Context management | `references/context.md` | Pass explicitly, use for request-scoped values only, check `ctx.Err()`, never store in structs/globals. |

## Tools & scripts

```bash
scripts/concurrency-check.sh static ./...   # go vet (atomic, copylocks, lostcancel) + staticcheck (SA6002, SA1029, SA1012, SA2000, SA2003)
scripts/concurrency-check.sh race   ./...   # go test -race -count=1 ./...
scripts/concurrency-check.sh all    ./...   # static + race
scripts/sched-trace.sh <cmd> [args...]      # run a program with GODEBUG=schedtrace=1000,scheddetail=1
```

- `go test -race` — required for any change to atomics, shared config, lazy init, pools or worker coordination.
- `go.uber.org/goleak` — add to tests for worker pools / long-lived goroutines: `func TestMain(m *testing.M) { goleak.VerifyTestMain(m) }`.
- `go tool pprof` block/mutex profiles — need `runtime.SetBlockProfileRate(1)` / `runtime.SetMutexProfileFraction(1)`; `go-perf-workflow/scripts/pprof-capture.sh` in `go-perf-workflow`.
- `runtime/trace` + `go tool trace` — scheduler/blocking view under load.
- `GODEBUG=schedtrace=1000,scheddetail=1` — scheduler state every second (`gomaxprocs`, `idleprocs`, `runqueue`, per-P/M info).

## References

- `references/worker-pools.md` — conditions, pool sizing (CPU vs I/O bound), benchmark evidence, implementation pitfalls, errgroup/semaphore.
- `references/atomics-vs-locks.md` — when atomics win/lose, memory model, typed atomics, CAS patterns, benchmark evidence.
- `references/lazy-init.md` — `sync.Once`, `OnceValue`/`OnceValues`, why hand-rolled atomic init is rarely worth it.
- `references/immutable-sharing.md` — deep-copy constructors, `atomic.Pointer[T]`, scaling large routing tables, when not to use.
- `references/context.md` — propagation, timeouts, cancellation, values (typed keys), worker/shutdown patterns.

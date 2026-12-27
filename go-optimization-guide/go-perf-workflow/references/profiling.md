# Profiling and diagnostics: finding the real cost

Sources: `docs/02-networking/bench-and-load.md`, `gc-endpoint-profiling.md`, `10k-connections.md`, `a-bit-more-tuning.md`, `dns_performance.md`, `connection_observability.md`; escape analysis and alignment articles in `docs/01-common-patterns/`.

## When to profile

- When optimizing any hot path, before and after the change: "optimization without a baseline is just guesswork."
- When a service is slow, uses too much CPU/memory, or has GC/latency spikes — profile under realistic production-like load.
- When a static analysis (escape analysis, fieldalignment, vet/staticcheck) raises a hypothesis: a profile confirms whether that code path actually matters.
- Not for cold code or toy programs: the guide's premise is services under sustained traffic; skip profiling if the code isn't hot.

## The profiling loop

Profile **under realistic load** — "profiling a system at rest rarely tells the full story". A profile taken when requests stack up, goroutines compete and memory churns shows the bottlenecks that actually limit throughput and inflate latency.

1. Run the service with `net/http/pprof` exposed on a local/dedicated port (never public without auth).
2. Apply load (vegeta/wrk/k6) or use production traffic.
3. Capture the relevant profile.
4. Map the hot frames to a pattern/skill; change one thing; re-profile.

### Enabling pprof

```go
import _ "net/http/pprof"          // registers handlers on http.DefaultServeMux

go func() {
    log.Println(http.ListenAndServe("localhost:6060", nil)) // separate port, localhost only
}()
```

### Capturing (manual or via `scripts/pprof-capture.sh`)

```bash
# CPU: 30 s sample under load
go tool pprof -http=:7070 'http://localhost:6060/debug/pprof/profile?seconds=30'
go tool pprof -top -nodecount=25 'http://localhost:6060/debug/pprof/profile?seconds=30'

# Heap: retained (inuse_space) vs allocated (alloc_space)
go tool pprof -http=:7070 'http://localhost:6060/debug/pprof/heap'          # default: inuse_space
go tool pprof -top -alloc_space 'http://localhost:6060/debug/pprof/allocs'

# Other profiles
curl -sS 'http://localhost:6060/debug/pprof/goroutine?debug=2'                # goroutine dump text
go tool pprof 'http://localhost:6060/debug/pprof/block'
go tool pprof 'http://localhost:6060/debug/pprof/mutex'
# Execution trace (scheduler, syscalls, blocking)
curl -sS -o trace.out 'http://localhost:6060/debug/pprof/trace?seconds=10'
go tool trace trace.out
```

Script: `scripts/pprof-capture.sh <cpu|heap|allocs|goroutine|block|mutex|trace> http://localhost:6060 [seconds] [outdir]`.

## What to look for in profiles

### CPU profile (under load)

- **Serialization hotspots**: frequent `json.Marshal`/unmarshal, encoding, templating during response generation.
- **Syscall overhead**: lots of `syscall.syscall` / `syscall.Read` / `Write` — inefficient socket handling, too many small unbuffered reads/writes (→ `go-io-efficiency`).
- **GC activity**: `runtime.gcDrain`, `runtime.scanobject`, `runtime.gcBgMarkWorker`, `runtime.mallocgc` — allocation pressure/GC cost (→ `go-memory-efficiency`). In the guide's `/gc` demo, allocation + GC was ~20% of CPU samples.
- **Scheduler overhead**: `runtime.schedule`, `runtime.mcall`, `runtime.findRunnable` — excessive goroutine churn/blocking; if they dominate, check worker/connection counts (→ `go-concurrency-efficiency`, `go-network-performance`).
- **Lock contention**: repeated locking on shared state, blocking channel ops (`sync.(*Mutex).Lock`, `runtime.semasleep`); check mutex/block profiles.
- **Inlined/conversion costs**: allocations attributed to `runtime.convT2E` / `runtime.convT64` indicate interface boxing (→ `interface-boxing.md`).
- **TLS handshake routines** hot → reuse connections / session resumption (→ `go-network-performance/references/sockets-dns-tls.md`).
- Flame graphs: wide blocks = time spent; deep call chains may mean unnecessary middleware/layers; unexpected frames (reflection, routing, serialization) are findings too.

### Heap profile

- Look at **`inuse_space`** to see what is retained (leaks, retained buffers, caches, long-lived connection state). In the guide's demo, 99.46% of 649 MB retained heap traced to one handler — the profile shows *what is still held*, not just what was allocated.
- Look at **`alloc_space` / `alloc_objects`** (or `-alloc_space` on the allocs profile) to find allocation *rate* hotspots when GC CPU is the problem; high alloc rate with small live set points to pooling/prealloc/escape fixes.
- **`goroutine` profile** (`?debug=2`) to see stuck/leaked goroutines (blocked reads without deadlines, missing cancellation).
- **`block` / `mutex` profiles** for contention and queueing.

### Execution trace (`go tool trace`)

- Shows where runtime time is spent blocked. In the 10K-connection echo experiment, traces showed `fd.Read` 23% vs `fd.Write` 75% of runtime — clear write-side backpressure — which motivated buffered writes.
- Useful for scheduler latency, syscall blocking, GC pauses and goroutine lifecycle at high concurrency.

### Connection-level lifecycle instrumentation

For network apps, wrap each phase and measure separately (`connection_observability.md`): DNS lookup (`net.Resolver`), dial (`net.Dialer.DialContext`), TLS handshake (`tls.Conn.Handshake`), application read/write (a `net.Conn` wrapper), close. Put them in spans (OpenTelemetry) so a slow request's phase is attributable. Keep logging cheap — see `go-network-performance/references/observability.md` (metrics first, sampling, aggregate per connection; per-read/per-write logging itself changes performance).

## GODEBUG diagnostics

| Env var | Shows |
|---|---|
| `GODEBUG=gctrace=1` | GC cycles, heap goals, pause/CPU info — confirm GC frequency/overhead before GOGC/GOMEMLIMIT tuning |
| `GODEBUG=schedtrace=1000,scheddetail=1` | Scheduler state each second: `gomaxprocs`, `idleprocs`, `threads`, `spinningthreads`, `needspinning`, `idlethreads`, `runqueue`, `gcwaiting`, per-P (`schedtick`, `syscalltick`, `runqsize`, `timerslen`) and per-M lines |
| `GODEBUG=netdns=go` / `cgo` / `2` | Force pure-Go or cgo resolver; `2` logs DNS queries/timing/fallbacks |
| `GODEBUG=netpoll=1` | netpoller event logs (`poll returned n=...`, `waking g=...`) |
| `GODEBUG=netpollWaitLatency=100` | Experimental poller fairness knob (guide anecdote: −15% p99 read latency in one HTTP/2 scenario; validate on your Go version) |

Use `GODEBUG` output to confirm a hypothesis before touching knobs. Example scheduler output (idle process):

```
SCHED 3024ms: gomaxprocs=14 idleprocs=14 threads=26 spinningthreads=0 needspinning=0 idlethreads=20 runqueue=0 gcwaiting=false nmidlelocked=1 stopwait=0 sysmonwait=false
```

## Escape analysis (`-gcflags=-m`)

```bash
go build -gcflags="-m" ./...          # diagnostics: "x escapes to heap", "moved to heap: x", "leaking param", "can inline ..."
go build -gcflags="-m=2" ./...        # more detail
go build -gcflags="all=-m" ./...      # include dependencies (noisy)
```

Interpretation: `moved to heap` / `escapes to heap` mark heap placement. Readability matters: returning a pointer from a constructor escaping is idiomatic; only chase escapes on measured hot paths (guide's "When It's Fine to Let Values Escape").

Also useful: `go build -gcflags="all=-N -l"` only for debugging with Delve (disables optimizations/inlining — never benchmark it).

## Struct layout analyzer

```bash
go install golang.org/x/tools/go/analysis/passes/fieldalignment/cmd/fieldalignment@latest
fieldalignment ./...                        # reports structs whose reorder saves bytes / pointer bytes
betteralign ./...                           # drop-in replacement that can auto-rewrite safely
betteralign -apply ./...                    # apply fixes (preserves comments; refuses unsafe layouts)
```

The analyzer's own help says its diagnostics "very rarely indicate a significant problem" — act only when the struct is allocated in large numbers or sits in hot/cache-sensitive data (`go-memory-efficiency/references/struct-alignment.md`).

## Static analyzers mapped to guide patterns

| Tool | Finds | Guide pattern |
|---|---|---|
| `fieldalignment`, `betteralign` | suboptimal struct layout (size/pointer bytes) | struct field alignment |
| `prealloc -forloops` | slice declarations that could be preallocated | memory preallocation |
| `staticcheck` `SA6002` | non-pointer values in `sync.Pool` (allocates on every Put/Get) | object pooling |
| `staticcheck` `SA1029`, `SA1012` | built-in type as context key; nil context | context management |
| `staticcheck` `SA2000`, `SA2003` | `wg.Add` inside goroutine; defer after lock | concurrency correctness |
| `go vet` `atomic`, `copylocks`, `lostcancel` | atomic misuse, copying locks, discarded cancel | atomics / context / concurrency |
| `go test -race` | data races | atomics, lazy init, immutable data, any concurrent change |
| `uber-go/goleak` (library) | leaked goroutines in tests | worker pools, long-lived connections |
| `go tool pprof`, `go tool trace` | CPU/heap/block/scheduler evidence | all |
| `benchstat` | statistically compared benchmark results | all |

The `go-memory-efficiency/scripts/memory-check.sh` and `go-concurrency-efficiency/scripts/concurrency-check.sh` wrappers run the relevant subset for you.

## Profiling anti-patterns

- Profiling an idle or trivially-loaded process.
- Looking only at CPU and missing allocation/GC, blocking, or connection-lifecycle costs.
- Leaving per-read/per-write/per-phase logging on at production concurrency: it adds I/O, CPU and log volume and can itself change the latency you are measuring.
- Optimizing a frame that is hot only because of a benchmark harness artefact (see `stack-escape.md`).
- Tuning knobs (GOGC, GOMAXPROCS, buffers, socket options) without a before/after profile.

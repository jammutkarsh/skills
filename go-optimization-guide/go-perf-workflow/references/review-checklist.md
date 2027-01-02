# Go performance review checklist

Use this when reviewing Go code or a change for performance **without** (or before) profiling. Each row is a conditional trigger: the code shape is a reason to *look and measure*, not a mandate to rewrite. Open the matching reference to check the guide's "when to use / when to avoid" list before recommending the pattern.

## Conditional triggers

| If you see… | Candidate pattern | Require first | Reference / check |
|---|---|---|---|
| `bytes.Buffer{}` / scratch slices allocated per request inside hot handlers, alloc_space profile on `runtime.mallocgc`, high GC CPU | `sync.Pool` | high uniform churn + local lifecycle + resettable; not for long-lived/shared objects | `go-memory-efficiency/references/object-pooling.md`; `memory-check.sh pool` (staticcheck SA6002) |
| `sync.Pool` stores non-pointer values (`pool.Put(buf)` where `buf` is a `[]byte`/struct) or buffers are returned to the pool while slices into them are still referenced | fix pool misuse: pool pointers (`*[]byte`, `*bytes.Buffer`), reset on use, copy out retained data, drop oversized buffers | `SA6002`; ownership rule | `object-pooling.md`; `memory-check.sh pool` |
| `var out []T` / `out := []T{}` followed by a `for`/`range` that only appends, with known bound | `make([]T, 0, n)` / `make([]T, n)`; map capacity hint | size known or reasonably predictable; not when widely variable or over-allocation risk | `memory-preallocation.md`; `memory-check.sh prealloc` (`prealloc -forloops`) |
| Large structs/slices or per-goroutine counters in one struct on a cache line; memory-bound loops over millions of structs | reorder fields; pad hot fields | many instances or demonstrated cache/false-sharing cost; not API/binary-layout sensitive | `struct-alignment.md`; `memory-check.sh alignment` (`fieldalignment`/`betteralign`) |
| Large structs (e.g. multi-KB) put into `interface`, `any`, `[]Shape`, generic `any` containers; `runtime.convT*` in CPU profile | pass pointer; typed/generic containers; concrete types on hot paths | boxing is in a hot loop/large value; abstraction not more valuable | `interface-boxing.md` |
| 64KB copies per op, `io.Copy` into fresh buffers, slicing a large buffer then copying, mmap vs pread claims | slicing, `io.CopyBuffer` reuse, direct `unix.Mmap` access | I/O/memory-bandwidth bound, not compute-bound; alias safety understood | `zero-copy.md` |
| GC tuning asked (`GOGC`, `GOMEMLIMIT`), container OOMs, long-lived caches pinning memory | `GOMEMLIMIT`, cautious `GOGC`, `weak` pointers (Go 1.24+) | GC profile confirms bottleneck; container memory limit known | `gc-tuning.md`; `GODEBUG=gctrace=1` |
| Pointers returned from hot small helpers, `new(T)` in loops, closures capturing large locals, `-gcflags=-m` shows heap escape on hot path | value types, restructure call chain | small short-lived objects; code stays clear; constructor pointers are fine to escape | `stack-escape.md`; `memory-check.sh escape` |
| One goroutine per unbounded task/request/connection; thousands of runnable goroutines; scheduler frames in profile | worker pool / bounded concurrency (`errgroup.SetLimit`, semaphore) | unbounded/high volume, capping protects resources; not when per-task latency is critical or workload small | `go-concurrency-efficiency/references/worker-pools.md` |
| Shared counter/flag with `sync.Mutex` in a hot loop; simple single-word state | typed atomics (`atomic.Int64`, `atomic.Bool`, `atomic.Pointer[T]`) | single-word simple state; multi-field invariants stay under mutex | `atomics-vs-locks.md`; `go vet` atomic; `-race`; `concurrency-check.sh` |
| Expensive setup at init/first use; repeated `if x == nil { x = ... }`; custom CAS-based init | `sync.Once`, `sync.OnceValue/Values` | costly init, maybe-never-used resource, exactly-once needed | `lazy-init.md` |
| Config/routing table/feature flags read from many goroutines on every request; RWMutex contention | immutable snapshot + `atomic.Pointer[T]` | read-heavy, write-light, eventual consistency OK | `immutable-sharing.md` |
| `context.Background()`/`TODO()` deep in call chain; no timeouts on DB/HTTP; `context.WithValue(..., "string", ...)`; stored contexts; missing `cancel()` | context propagation, typed keys, cancellation | visible correctness bug or resource leak (not raw speed) | `context.md`; `go vet lostcancel`; `concurrency-check.sh` |
| 10,000 small `Write`s/reads in a loop, unbuffered file writes, `bufio` without `Flush()`, tiny buffer sizes assumed optimal | `bufio.Writer/Reader` + Flush; sized buffers; pooled bufio readers/writers | frequent small I/O; throughput > per-op latency; always Flush and check error | `go-io-efficiency/references/buffering.md` |
| One DB/RPC/fsync/hash call per item; batchable work allows slight latency | batching by size + time + shutdown flush | per-item fixed cost dominates; durability preserved; not when immediate action needed | `batching.md` |
| `http.Client{}` default / huge timeout; `resp.Body` not drained; Transport fields copy-pasted on zero-value Transport | tuned `Transport` cloned from defaults; drain+close body; per-upstream client when limits differ | downstream behavior, concurrency profile known | `go-network-performance/references/http-client-server.md` |
| One goroutine per long-lived conn with no read/write deadlines; writes flushed per message at 10K connections; slow-client stalls | deadlines + heartbeat, buffered writes + periodic flush, bounded queues, rate limits | long-lived connections and load; think about tail latency vs throughput | `connections-at-scale.md`, `long-lived-connections.md` |
| No admission control/backpressure on overload; cascading failures from slow dependency | passive/active load shedding, bounded queues, timeouts, circuit breaker, 503 + Retry-After | real overload risk; thresholds from metrics | `resilience.md` |
| Socket options/TCP_NODELAY/keepalives/SO_REUSEPORT pasted in; DNS/TLS handshake latency | verify option actually needed; TLS resumption; DNS caching/pre-resolution | measured bottleneck at that layer; platform limits | `sockets-dns-tls.md` |
| `GOMAXPROCS`/thread pinning/CPU affinity requests; scheduler frames hot | scheduler tracing first; usually leave defaults | traces show specific starvation/contention | `connections-at-scale.md` (scheduler section) |
| Binary size, `-ldflags`, `-gcflags`, static builds; Go upgrade changes | build flags; version-specific measurement | size/debuggability trade-offs; re-benchmark your workload | `go-build-and-versions` |

## Review rules

- **Report hypotheses + evidence to collect**, not commands: "this allocates per request — check `allocs/op` with `bench.sh` / alloc profile".
- **Check the "avoid" list first.** E.g. don't suggest `sync.Pool` for long-lived shared objects, preallocation when sizes vary wildly, batching when every item is immediately needed, buffering when per-op latency is critical, worker pool when each task must run immediately.
- **Count allocations** (`-benchmem`), not just ns/op. Several patterns (pooling, preallocation, boxing, batching) win primarily by removing allocations/GC work even when time looks similar.
- **Correctness first.** Concurrency changes need `go test -race`; any pool/zero-copy/batching/circuit-breaker code needs ownership, aliasing and failure-mode review.
- **Prefer the simpler tool**: `errgroup.SetLimit` over hand-rolled pool; `sync.OnceValue` over CAS init; typed atomics over `unsafe.Pointer`; standard library before custom lock-free structures.
- **Verify at the right scale**: a microbenchmark win that does not show in the load test is not a production win.

## Accuracy notes: guide claims that need care

These are places where the article text or sketch code is stale, incomplete, or a simplification. Each is expanded in the relevant reference. Don't repeat the raw claim as universal advice.

| Guide claim / sketch | What to do instead |
|---|---|
| TLS config sets `PreferServerCipherSuites: true` and hard-coded `CipherSuites` | As of current Go, `PreferServerCipherSuites` is deprecated and ignored; `CipherSuites` applies only to TLS 1.0–1.2 and its order is ignored; TLS 1.3 suites are not configurable. Defaults are safe and fast — tune only with a reason (see `sockets-dns-tls.md`). |
| "Enable `TCP_NODELAY` for latency" | Go's `net` package enables it by default (`TCPConn.SetNoDelay` default true). Only relevant on raw syscall sockets where Nagle was left on. |
| "Don't share an `http.Client` across multiple hosts" | A `Transport` already pools per scheme+host; sharing a client across hosts is normal. Use separate clients/transports per upstream when you need different timeouts, limits, TLS config, or pool isolation (e.g. `MaxIdleConns` is global). |
| "Create a fresh dialer per request to force a fresh DNS lookup" | Transport reuses keep-alive connections without dialing or resolving. A new dialer only affects *new* connections; to re-resolve, expire idle connections / use pre-resolved IPs with refresh / custom resolver. |
| Circuit-breaker sketch (`Report` calls `Allow`, unprotected `lastOpen`) | Racy and double-counts half-open trials. Prefer a maintained library (e.g. gobreaker/failsafe-go) or a careful mutex-protected implementation with `-race` tests. |
| `DynamicBuffer` sketch (resizable channel with mutex) | Swapping channels while producers/receivers hold the old one loses or stalls items; `Dequeue` reads `db.ch` without the lock. Prefer fixed bounded queues with metrics/autoscaling unless you can prove and test a safe design. |
| Atomic 3-state lazy init (spin with `runtime.Gosched`) | If `expensiveInit` panics, waiters spin forever (the blog itself warns); `sync.Once` / `OnceValue(s)` is the default. Use typed atomics, not `unsafe.Pointer` + legacy funcs. |
| `context.WithValue(ctx, "stringKey", v)` examples | Use an unexported defined key type; `staticcheck` SA1029 flags string keys. Avoid context as a general data bag. |
| "Always align structs" | `fieldalignment`'s own help: diagnostics "very rarely indicate a significant problem". Sort fields when structs are numerous or cache/memory sensitive; don't reorder structs whose layout is relied on (positional literals, binary encoding, unsafe, atomic alignment) — `betteralign` refuses those automatically. False sharing gain measured 3–6%. |
| Preallocate "everything you can" | Over-preallocation can be slower and heavier (the blog's `n/4` stack preallocation added ~150 KB and slightly regressed). Preallocate only when size is known/predictable and allocation shows up in profiles. |
| `x/exp/mmap` described as zero-copy | `mmap.ReadAt` still copies into your buffer; it only removes the per-read syscall. True zero-copy needs direct access to mapped memory (`unix.Mmap`), and only pays off when the workload is memory-bound. |
| Boxing "always allocates regardless of size" | Boxing into an escaping interface costs a copy/allocation for non-pointer values; small values cost little and the compiler can eliminate some non-escaping conversions. Measure with `-benchmem` / `-gcflags=-m` before contorting APIs. |
| `-ldflags="-s -w"` listed under performance flags | It shrinks binaries by stripping symbols/DWARF; it does not make code faster and hurts Delve, `perf` and pprof disassembly (Go's own pprof profiles still show names and lines). Keep an unstripped artifact for debugging. |
| `GOGC=50` suggested for many connections | The guide's GC article says profile first and leave GOGC alone unless measured; for memory ceilings set `GOMEMLIMIT` (leave headroom for non-heap memory). |
| quic-go limitations (no active connection migration) | Stated for quic-go v0.52.0 at the time of writing; check the current release notes. |
| 10K-connections OS tuning numbers | Linux sysctls (`somaxconn`, port range, `tcp_tw_reuse`, `tcp_fin_timeout`) are examples and platform-specific; macOS lacks equivalents. Measure your host/container limits. |
| Synthetic benchmark deltas in articles | Microbenchmarks on specific hardware/Go versions; re-measure for your version/platform. Go 1.27's JSON encode regression is one example of version-specific behavior (`go-build-and-versions`). |
| `GODEBUG=netpoll=1` and `netpollWaitLatency` expose/tune the netpoller | Neither exists in the Go runtime; use `go tool trace`. |
| `GODEBUG=netdns=2` logs DNS queries, slow responses and retries | It prints resolver selection only; time lookups in code (`httptrace`). |
| `CurvePreferences: {CurveP256, X25519}` | Leave unset: an explicit list replaces the defaults and drops post-quantum hybrid key exchange. |
| `syscall.SO_REUSEPORT` | Undefined on linux/amd64; use `golang.org/x/sys/unix`. |
| Slices grow ~25% above 1024 elements (1024 → 1280) | The taper starts at 256; a `[]int` of cap 1024 grows to 1536. |
| Connections are not reused unless the body is read to EOF | Go 1.27+ drains up to 256 KiB / 50 ms on `Close`; drain yourself for older toolchains. |
| `NewRateLimiter(rate)` token bucket | Refills 1 token per second, so it sustains 1/s, not `rate`; use `golang.org/x/time/rate`. |
| Pooling `[]byte` values in `sync.Pool` | Allocates on `Put` (SA6002); pool a pointer. |
| Flush every 10 writes per connection | Never flushes the tail and stalls request/response clients; flush when no complete message is buffered. |
| `readFrame` allocates the peer-supplied length | Reject lengths above a protocol maximum first. |

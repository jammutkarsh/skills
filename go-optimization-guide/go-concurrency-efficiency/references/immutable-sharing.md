# Immutable data sharing

Source: `docs/01-common-patterns/immutable-data.md`.

Instead of guarding shared data with locks, publish data that is **never mutated after creation**. Multiple goroutines read it without synchronization; updates create a new immutable snapshot and swap it in atomically (copy-on-write). Eliminates lock contention and entire classes of race conditions.

## When to use immutable data sharing (from the guide)

Ideal when:

- **The data is read-heavy and write-light** (e.g. configuration, feature flags, global mappings). The cost of creating new immutable versions is amortized over many reads, and avoiding locks gives a performance boost.
- **You want to minimize locking without sacrificing safety.** Sharing read-only data removes the need for mutexes or coordination, reducing deadlocks/races.
- **You can tolerate minor delays between update and read (eventual consistency).** Readers may briefly see the previous snapshot; if exact timing isn't critical, the tradeoff simplifies the concurrency model.

## When it is less suitable (from the guide)

- **Updates must be transactional across multiple pieces of data**, or **updates happen frequently** — the cost of repeated copying or lack of coordination can outweigh the benefits.

**Decision check:** read-mostly snapshot with rare reloads and acceptable brief staleness → immutable pointer swap. Frequent writes, multi-field transactions, or strict read-your-write needs → mutex/other synchronization.

## How

### 1. Shared config (deep copy in constructor)

```go
type Config struct {
    LogLevel string
    Timeout  time.Duration
    Features map[string]bool // reference type: must be copied
}

func NewConfig(logLevel string, timeout time.Duration, features map[string]bool) *Config {
    copied := make(map[string]bool, len(features))
    for k, v := range features {
        copied[k] = v
    }
    return &Config{LogLevel: logLevel, Timeout: timeout, Features: copied}
}

var currentConfig atomic.Pointer[Config] // Go 1.19+ typed pointer

func LoadInitialConfig() {
    currentConfig.Store(NewConfig("info", 5*time.Second, map[string]bool{"beta": true}))
}

func GetConfig() *Config { return currentConfig.Load() }
```

Readers call `GetConfig()` once per request/operation and use that snapshot throughout. Reloads construct a complete new `Config` and `Store` it; old snapshots stay valid for in-flight readers (GC frees them later).

**Deep immutability matters:** maps and slices are reference types. A shallow struct copy still shares the map/slice — one goroutine mutating it breaks readers. Copy every reference field in the constructor; don't expose internal maps/slices for mutation; don't mutate after publishing.

### 2. Immutable routing table

```go
type RoutingTable struct {
    Routes []Route // unexported or treated as read-only after publish
}

func NewRoutingTable(routes []Route) *RoutingTable {
    copied := make([]Route, len(routes))
    copy(copied, routes)
    return &RoutingTable{Routes: copied}
}

var currentRoutes atomic.Pointer[RoutingTable]

func GetRoutingTable() *RoutingTable { return currentRoutes.Load() }
```

Readers range over the snapshot lock-free; updates publish a new table.

### 3. Scaling updates when tables grow

Rebuilding everything per change stops scaling at some size. The guide's options:

- **Segmented routing**: split by tenant into `map[string]RoutingTable`; an update clones just that tenant's slice and publishes a new map. Reduces work and blast radius.
- **Indexed routing table**: `map[string]RouteHandler` for exact-path lookups; clone the map, change one entry, publish (fast for moderate sizes; reads O(1)).
- **Hybrid staging + publishing**: build/modify a mutable staging copy under a mutex, then convert to an immutable snapshot and store atomically. Lets complex batch updates happen without locking readers.

## Verify with tools

- `go test -race ./...` — required for all shared-snapshot code (`bash <skill-dir>/scripts/concurrency-check.sh race`).
- Benchmark vs an `sync.RWMutex` version if the read path is hot: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh`; the guide does not provide a generic immutable-data benchmark and points to the atomics article's benchmark comparing `atomic.Value` with `RWMutex` under concurrent reads (`references/atomics-vs-locks.md`).
- Correctness tests: concurrent readers + writer swapping snapshots under `-race`; verify readers never observe partially updated maps.
- Memory profile (`inuse_space`) after many reloads: old snapshots are freed once readers release them; if heap grows, check for accidental retained references.

## Caveats / pitfalls

- **Caveat (skill note):** `sync/atomic.Value` requires consistent concrete types and panics on mixed types; prefer `atomic.Pointer[T]` (Go 1.19+) for typed snapshots. Never use `atomic.Pointer` with a value that is mutated after publishing.
- **Caveat (skill note):** readers that hold the snapshot pointer across a long operation see the old config until they reload it — that's the eventual consistency the guide mentions. For request-scoped consistency this is usually desired.
- **Caveat (skill note):** copying a map/slice on every write is O(n) allocations; for frequent writes use sharded/segmented snapshots, a COW-friendly structure, or a mutex-guarded write path, not a giant immutable clone per change.
- Don't pass internal `Routes`/`Features` slices/maps to callers who may write; return copies or keep them encapsulated.
- `atomic.Pointer` must not be copied after first use (noCopy); keep it as a package-level or pointer-embedded field (`go vet copylocks`).

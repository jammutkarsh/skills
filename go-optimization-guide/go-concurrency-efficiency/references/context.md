# Efficient context management

Source: `docs/01-common-patterns/context.md`.

`context.Context` carries deadlines, cancellation signals and request-scoped values across API boundaries. Its performance value is not raw speed — it is avoiding wasted work, stuck goroutines and resource leaks under deadlines/cancellation.

## When context matters (use it)

- **HTTP request handling**: each request carries `r.Context()`, canceled when the client disconnects. Check `<-ctx.Done()` to exit early instead of doing wasted work.
- **Database / RPC calls with timeouts**: `context.WithTimeout` + `QueryContext` (or driver equivalent) bounds operations so the app does not hang indefinitely and failures don't cascade.
- **Worker / goroutine coordination**: `context.WithCancel` propagates a stop signal to all workers; workers select on `<-ctx.Done()`.
- **Graceful shutdown in CLIs/services**: `signal.NotifyContext(context.Background(), os.Interrupt)` cancels on signal; cleanup then exit.
- **Streaming / real-time pipelines**: `select { case <-ctx.Done(): return; case data := <-ch: ... }` exits readers cleanly.
- **Request-scoped metadata** (request IDs, tracing spans, rate-limit decisions) passed through middleware layers: `context.WithValue`.

**Performance note from the guide:** there is usually nothing directly to benchmark; benefits show up as reduced memory leaks, fewer stuck goroutines, more predictable lifetimes, and less wasted computation, best observed with profiling/goroutine observability.

## Best practices (from the guide)

- **Always pass `context.Context` explicitly, typically as the first argument** to a function. Makes propagation transparent and traceable across API boundaries/layers.
- **Don't store contexts in struct fields or global variables.** They can go stale, be reused unintentionally, and make cancellation harder to reason about.
- **Use `WithValue` only for request-scoped metadata, not business logic or application state.** Overusing context as a general data store creates tight coupling and hurts testing/tracing.
- **Check `ctx.Err()` to distinguish `context.Canceled` from `context.DeadlineExceeded`** so callers can respond appropriately (user cancel vs timeout).

## How: patterns from the guide

```go
// HTTP handler exits when the client goes away
func handler(w http.ResponseWriter, req *http.Request) {
    ctx := req.Context()
    select {
    case <-time.After(5 * time.Second):
        fmt.Fprintln(w, "Response after delay")
    case <-ctx.Done():
        log.Println("Client disconnected:", ctx.Err())
    }
}

// DB query with timeout (always defer cancel)
ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
defer cancel()
rows, err := db.QueryContext(ctx, "SELECT * FROM users")

// Worker shutdown
ctx, cancel := context.WithCancel(context.Background())
for i := 0; i < 10; i++ { go worker(ctx, i) }
// ... when done:
cancel()

func worker(ctx context.Context, id int) {
    for {
        select {
        case <-ctx.Done():
            return
        case job := <-jobs:
            process(job)
        }
    }
}

// Graceful CLI shutdown
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
defer stop()
<-ctx.Done()

// Stream processor
func streamData(ctx context.Context, ch <-chan Data) {
    for {
        select {
        case <-ctx.Done():
            return
        case data := <-ch:
            process(data)
        }
    }
}
```

Pass the request context down rather than creating a fresh `context.Background()` at each layer; each layer may derive a shorter timeout/deadline from the parent (`WithTimeout`, `WithDeadline`). Check `errors.Is(err, context.DeadlineExceeded)` / `context.Canceled` where behaviour differs.

## Values: keys and safety

```go
// Recommended: unexported typed key to avoid collisions.
type ctxKey string
const requestIDKey ctxKey = "requestID"

ctx := context.WithValue(context.Background(), requestIDKey, "12345")
id, _ := ctx.Value(requestIDKey).(string)
```

- The guide's examples use plain string keys (`"requestID"`, `"rateLimited"`). **Caveat (skill note):** built-in types as keys are collision-prone; `staticcheck` flags this as **SA1029** ("should not use built-in type string as key for value; define your own type"). Use an unexported defined type and typed helper functions.
- Values should be small, immutable, and scoped to the request; don't pass required dependencies through context.
- For work that must outlive a request's cancellation while keeping its values, Go 1.21+ has `context.WithoutCancel(ctx)` followed by a bound timeout (this repo's `go-conventions` skill covers boundary conventions around gin contexts).

## Verify with tools

- `scripts/concurrency-check.sh static ./...` — runs `go vet -lostcancel` (discarded cancel funcs) and staticcheck `SA1029` (bad keys) + `SA1012` (nil context).
- `go test -race -count=1 ./...` — cancellation paths sharing state.
- Tests: assert handlers return promptly when ctx is canceled (`context.WithCancel`, cancel after start); use `ctx.Err()` distinctions; watch `go.uber.org/goleak` for goroutines stuck after shutdown.
- Live: goroutine profile `?debug=2` for leaked/stuck workers; pprof block profile for goroutines blocked on channels/locks.
- `go vet` catches missing `cancel()` (`lostcancel`); still call `defer cancel()` in the function that created it (not the parent).

## Caveats / pitfalls

- **Caveat (skill note):** `context.WithValue` and `WithTimeout` allocate a child context/timer; `defer cancel()` releases timer resources and stops propagation — forgetting it leaks until the parent/deadline expires.
- **Caveat (skill note):** `WithCancel`/`WithTimeout` should be called in the function that also defers cancel; returning a context without its cancel function is a common leak (vet `lostcancel`).
- **Caveat (skill note):** a deadline more than N levels up may already be exceeded; derived timeouts should be shorter than the parent's remaining budget. Check `ctx.Deadline()` when composing.
- **Caveat (skill note):** redirecting `context.Background()` in library/helper code breaks cancellation; accept a context parameter instead (the standard library naming is `ctx context.Context` first).
- Closing a connection from `ctx.Done()` (guide's long-lived-connections pattern) unblocks reads that don't natively support contexts — on Go 1.21+ `context.AfterFunc(ctx, func() { conn.Close() })` is a cleaner version (skill note).

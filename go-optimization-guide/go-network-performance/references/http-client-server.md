# Efficient `net/http`, `net.Conn`, and UDP

Source: `docs/02-networking/efficient-net-use.md` (with `networking-internals.md` background).

## Choosing the right tool (from the guide)

| Scenario | Preferred tool |
|---|---|
| REST/gRPC, general APIs | `net/http` |
| HTTP under load | Tuned `http.Transport` |
| Custom TCP protocol | `net.Conn` |
| Framed binary data | `net.Conn` + buffer management |
| Fire-and-forget telemetry | `UDPConn` |
| Latency-sensitive game updates | `UDP` |

## When to tune instead of using defaults (from the guide)

`net/http` is stable, ergonomic and capable for ~80% of use cases. Its defaults are tuned for convenience, not for performance under stress: tune when traffic spikes, latency budgets shrink, or profiling/load tests show connection churn, exhausted ports/FDs, blocked goroutines, buffer/syscall overhead, or handshake cost. Don't leave out body drains on any client that should reuse connections. Drop to `net.Conn` only for internal binary protocols or extreme throughput where HTTP semantics are unused overhead; use UDP only for fire-and-forget datagrams.

## HTTP client rules (each is conditional on a hot client path)

1. **Drain and close `resp.Body`.** An HTTP/1 connection is reused only if the body reached EOF. Go 1.27+ drains up to 256 KiB (for at most 50 ms) on `Close`; Go 1.26 and earlier close the connection instead. Draining yourself covers older toolchains. Without reuse, load opens a new TCP connection per request (port/FD exhaustion, latency cliffs).

   ```go
   resp, err := client.Get(url) // or Do
   if err != nil { return err }
   defer resp.Body.Close()
   defer io.Copy(io.Discard, resp.Body) // deferred last, runs first: drains what you did not read
   ```

2. **Tune a dedicated `http.Transport` when defaults are too tight** (high concurrency to one host, spikes, slow downstreams):

   ```go
   transport := &http.Transport{
       MaxIdleConns:          1000,              // total idle conns across hosts
       MaxIdleConnsPerHost:   100,               // default is 2 — usually the first bottleneck
       MaxConnsPerHost:       100,               // cap concurrent conns per host (0 = unlimited)
       IdleConnTimeout:       90 * time.Second,
       ExpectContinueTimeout: 0,                 // only when clients don't rely on 100-continue
       DialContext: (&net.Dialer{
           Timeout:   5 * time.Second,
           KeepAlive: 30 * time.Second,
       }).DialContext,
   }
   client := &http.Client{Transport: transport, Timeout: 2 * time.Second}
   ```

   - **Caveat (skill note):** start from `http.DefaultTransport.(*http.Transport).Clone()` and modify fields — creating `&http.Transport{}` drops the defaults for `Proxy`, `ForceAttemptHTTP2`, `TLSHandshakeTimeout` (10 s), `IdleConnTimeout` (90 s), `ExpectContinueTimeout` (1 s), etc. `MaxIdleConnsPerHost` defaults to 2; `MaxIdleConns` defaults to 100.
   - **`MaxConnsPerHost`** prevents connection stampedes on a downstream during spikes and stops exhausting resources on the backend (guide: default client opens unbounded connections).
   - **`ExpectContinueTimeout: 0`** removes the 100-continue wait when you POST large bodies to servers that don't handle `100 Continue` properly — not a blanket default.
   - **Small `http.Client.Timeout`** instead of a long safety timeout: long timeouts hold goroutines, buffers and sockets under pressure. Pair with retries/backoff (e.g. go-retryablehttp) for resilience. (Skill note: `Client.Timeout` covers reading the whole body including streaming; use per-request `context.WithTimeout` for streaming/body-specific budgets.)
   - **`IdleConnTimeout`/`MaxIdleConnsPerHost`** should match the upstream's keep-alive behavior; too short causes handshake churn, too long holds sockets (see `sockets-dns-tls.md` re stale DNS with persistent connections).

3. **DNS freshness with custom dialers** — the guide notes Go has no built-in DNS cache and transport reuses connections so DNS is not queried again while a connection is reused (a problem in Kubernetes when service IPs change under long-lived connections). Creating a fresh `net.Dialer` per dial makes every *new* dial resolve again.

   **Caveat (skill note):** a new dialer per request does **not** force a fresh lookup while the transport keeps reusing a keep-alive connection; it only affects newly established connections. To re-resolve periodically, expire idle connections (`IdleConnTimeout`, `CloseIdleConnections`), pre-resolve IPs with a background refresh (`sockets-dns-tls.md`), or use a custom `Resolver`/dialer policy deliberately.

4. **Per-upstream clients vs one shared client.** Guide advice: create a dedicated `http.Client` for each upstream service instead of sharing one across hosts.

   **Caveat (skill note):** `http.Transport` already pools connections **per scheme+host**, so sharing a client across hosts is normal and safe. Valid reasons to split clients/transports per upstream: different timeouts/retry budgets, different `MaxConnsPerHost` limits, separate TLS configs/certs, pool isolation (the global `MaxIdleConns` cap and per-host idle limits are shared; one hot upstream can starve idle slots for another), and per-upstream metrics/ConnState hooks.

5. **`ConnState` / `ConnContext` hooks** — use to observe connection transitions (`StateNew`, `StateActive`, `StateIdle`, `StateHijacked`) and attach per-connection values for debugging leaks/hangs. Only for debugging/tracing at low rate (per-connection logging at high RPS is expensive — `observability.md`).

## HTTP server buffers and framing

- **`http.Server` has no `ReadBufferSize`/`WriteBufferSize` fields.** The guide suggests pre-sizing buffers when you need fewer syscalls/lower GC under load (4 KB–8 KB is a balanced start for typical headers/small JSON): use a custom `net.Listener` whose `Accept` wraps the `net.Conn` in a buffered reader of your size, or use `fasthttp` which exposes `ReadBufferSize`/`WriteBufferSize` directly. (Skill note: the `http.Transport` *client* does have `ReadBufferSize`/`WriteBufferSize` fields for its own bufio buffers.)
- **`bufio.Reader.Peek` for framed protocols**: peeking a length header avoids fragmented reads and extra syscalls when implementing framing over TCP (`header, _ := reader.Peek(8)`); it does not advance the buffer.
- **Pool `bufio.Reader`/`bufio.Writer` per connection** for churn-heavy servers:

  ```go
  var readerPool = sync.Pool{New: func() any { return bufio.NewReaderSize(nil, 4096) }}
  func getReader(conn net.Conn) *bufio.Reader {
      r := readerPool.Get().(*bufio.Reader)
      r.Reset(conn)
      return r
  }
  ```

  Reset on get; return after the connection handler finishes (don't pool a reader while another goroutine still reads from it).

## Dropping to `net.Conn` (when HTTP is overhead)

Consider raw `net.Conn` when you have internal binary protocols or hundreds of thousands of requests/sec and pay for HTTP semantics you don't use. You own framing, multiplexing (one in-flight message per connection unless you build more), flow control, metadata and error handling. The guide's example uses a pooled 4 KB buffer (`sync.Pool`) and enables `TCP_NODELAY` — **Caveat (skill note):** Go enables `TCP_NODELAY` by default on `*net.TCPConn` (`SetNoDelay` default true); setting it is only needed for custom syscall sockets where you disabled it.

For extreme concurrency/low latency, the guide mentions event-driven libraries `cloudwego/netpoll` (epoll-based, minimal GC, huge concurrent connection counts, RPC proxies/meshes) and `tidwall/evio` (non-blocking reactor loop for custom TCP/UDP/gateways). Trade-off: less standardization, more manual lifecycle management.

## UDP (when TCP is the wrong transport)

UDP suits log firehose ingestion, telemetry beacons, heartbeats, latency-sensitive game updates — high-volume, low-consequence datagrams. No handshake and cheap, but **no ordering, reliability or session tracking**. Use when loss is acceptable or handled at the application layer.

## Verify with tools

- Load test the client/server under realistic concurrency (`bash <skill-dir>/scripts/loadtest.sh`), watching p95/p99, status codes, and connection counts.
- pprof under load (`bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh cpu|allocs|goroutine <url>`): syscall time (`syscall.Read`/`Write`), `net/http.(*conn).serve`, `runtime.gcBgMarkWorker`, `runtime.schedule`/`findRunnable` (scheduler overhead), TLS handshake flames.
- `go tool trace`: blocking in `fd.Read`/`fd.Write`.
- `http.Server.ConnState` transitions + goroutine dump (`net/http.(*conn).serve` count) to spot leaked/idle connections.
- Check `net.Dialer`/transport behavior with tests: `httptest.Server` + counting established connections for reuse/drain verification; `go test -race`.

## Caveats / pitfalls

- Don't apply every `Transport` field blindly: values in the guide are examples for a high-concurrency client; your limits must match upstream capacity and timeouts. The guide itself warns for socket buffers: "measure them under load. Guessing or copying values from elsewhere usually doesn't work."
- Body drain can block on a huge/streaming body; for streaming responses, don't read the whole body — closing without drain prevents reuse by design.
- Draining reads data you may not need: skip it for very large bodies or when the connection will not be reused.
- `MaxConnsPerHost` limits total connections per host (dialing, active and idle), so requests block waiting for a slot and respect their context; tune it alongside `MaxIdleConnsPerHost`.
- TLS handshake is often the dominant latency in new connections; reuse + session resumption (`sockets-dns-tls.md`) matter more than micro-tuning transports.

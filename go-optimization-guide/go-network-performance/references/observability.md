# Connection lifecycle observability

Source: `docs/02-networking/connection_observability.md`.

High-level HTTP metrics hide where connection time goes. Instrumenting each phase — DNS, dial, handshake, reads/writes, teardown — turns "slow" into "DNS took 400 ms" or "handshake blocked on certificate validation".

## When this applies

- You're diagnosing tail latency, connection hangs, connection churn, resource leaks (sockets/goroutines/FDs) or failures that don't map to a single HTTP status/latency metric.
- Outbound connections to flaky/external services, proxies/load balancers with connection pools, mTLS services, services operating at high connection counts.
- **Not** a default for every small service: fine-grained instrumentation/logging adds CPU, I/O, storage cost — "logging at fine granularity across thousands of connections per second can quickly generate terabytes of data… and can affect latency." Use sampling/metrics-first below.

## Phases to instrument

1. **DNS resolution** — measure time from query to answer, log resolved IPs, distinguish transient/permanent failures. Wrap `net.Resolver`:

   ```go
   func resolveWithTracing(ctx context.Context, hostname string) ([]string, error) {
       start := time.Now()
       ips, err := net.DefaultResolver.LookupHost(ctx, hostname)
       log.Printf("dns: host=%s duration=%s ips=%v err=%v", hostname, time.Since(start), ips, err)
       return ips, err
   }
   ```
2. **Dialing** — intercept `net.Dialer.DialContext`: elapsed time and error per addr. Failures can be downstream unavailability or local resource exhaustion (ephemeral ports, SYN flood protection, fd limits, routing).
3. **TLS handshake/negotiation** — time `tls.Conn.Handshake()` separately from dial: slow handshakes may be network latency, or certificate validation/OCSP/CRL/policy cost (not always "bad network").
4. **Application reads/writes** — wrap `net.Conn` with a `tracedConn` whose `Read`/`Write` log/track bytes, duration, error. Distinguishes I/O blocking (buffer backpressure, TCP window exhaustion) from upstream processing. **Warning from the guide:** per-read/per-write granularity affects performance — don't leave it unsampled/unbounded at scale.
5. **Teardown** — time `Close()` and log errors; TCP close can involve FIN/ACK wait and `TIME_WAIT`; useful for leaks/connection-pool behaviour.

## Correlating phases: spans and context

Use a context-aware tracer (OpenTelemetry) to attach each phase as a span to one logical transaction (`tracePhase(ctx, tracer, "dns", fn)` → `tracer.Start(ctx, phase)` / `defer span.End()`). This stitches the timeline and ties errors to their stage.

**Detecting hangs:** per-phase timeouts + historical baselines. If dial completes but handshake never finishes → suspect certificate validation, MTU black holes, middlebox interference. Granular spans distinguish DNS hang, unresponsive handshake, blocked write (full buffers), delayed FIN.

## Keeping log volume manageable

At thousands of connections/sec, per-phase log lines are expensive. Strategies from the guide (examples use zap; principles apply to any logger):

- **Runtime-configurable log levels** — `zap.NewAtomicLevel()`, `atomicLevel.SetLevel(zap.WarnLevel)`; keep INFO/WARN normally, raise to DEBUG/TRACE during investigation.
- **Sampling** — e.g. `zapcore.NewSamplerWithOptions(logger.Core(), time.Second, 100, 10)` (first 100/sec, then every 10th); or log 1 in N connections.
- **Metrics-first, logs-for-anomalies** — emit phase durations/counters as metrics (Prometheus); log only when thresholds/percentiles are breached.
- **Aggregate per connection** — collect all phase timings in a map and emit one structured event per connection at the end instead of one line per phase.
- **Structured logs** — `zap.String("host", hostname)`, `zap.Duration("duration", elapsed)`, `zap.Strings("ips", ips)`, `zap.Error(err)` — easier correlation than `Printf`.

Metric names the guide suggests (examples following Prometheus conventions): `connection_dns_duration_seconds`, `connection_dial_duration_seconds`, `connection_dial_errors_total`, handshake duration/errors, bytes read/written, close durations. Define them explicitly; keep cardinality bounded (don't label by full remote addr/URL).

## Verify / operate

- Test with a fault-injecting proxy or `iptables`/`tc` delays, blackholed ports, slow DNS; check spans surface the right phase and per-phase timeouts fire.
- Watch overhead: compare load-test p99/CPU with instrumentation on vs off; use sampling under high QPS.
- Use pprof under load (`bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh cpu <url>`), `go tool trace`, `GODEBUG=netdns=2`, and connection state hooks (`http.Server.ConnState`, `ConnContext`) for deeper per-connection debugging without permanent logging.
- Keep per-connection buffered/correlated events bounded; export spans/metrics asynchronously (OTel batch exporter) — don't block the request path on logging I/O.

## Caveats / pitfalls

- **Caveat (skill note):** logging every read/write is only appropriate for debugging a subset of connections (sampled/flagged); leave `tracedConn` logging behind a runtime flag/level. Prefer counters/histograms for volume metrics.
- **Caveat (skill note):** never log full payloads or PII from connection data; log lengths/durations/errors only.
- **Caveat (skill note):** per-phase timers on very hot paths (e.g. `time.Now()` on every read) still cost; aggregate/sample. Use monotonic clock semantics (`time.Since`).
- High-cardinality labels (remote IPs, hostnames per request) blow up metrics storage; aggregate to service/dependency names or use traces/logs for identifiers.
- OpenTelemetry span-per-phase is great for diagnosis; make sampling rates intentional (head/tail sampling) so costs don't grow linearly with QPS.

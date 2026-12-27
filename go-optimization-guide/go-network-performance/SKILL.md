---
name: go-network-performance
description: Use when tuning Go networked services — net/http clients/servers, Transport and connection reuse, response bodies and timeouts, 10K+ concurrent connections, worker/goroutine limits, slow clients, bounds on queues, backpressure, load shedding, circuit breakers, long-lived connection memory leaks, TCP/UDP/HTTP2/gRPC/QUIC choices, socket options, keepalives, DNS caching, TLS handshake/resumption, GOMAXPROCS/scheduler tuning, or connection lifecycle observability. Networking advice is workload-dependent; start from the matching conditional reference and measure under realistic load.
category: performance
---

# Go network performance (conditional patterns)

Source: `docs/02-networking/` (13-part guide: benchmarking, internals, net/http & net.Conn, 10K connections, GOMAXPROCS/scheduler, resilience, long-lived connections, TCP/HTTP2/gRPC, QUIC, socket options, DNS, TLS, observability), plus `docs/01-common-patterns/buffered-io.md` and `batching-ops.md`.

The guide is explicit: networking behavior "depends heavily on workload shape and environmental details, including kernel settings, network topology, deployment model, and hardware. Universal rules are rare. When conclusions rely on assumptions rather than guarantees, those assumptions are stated explicitly." So every reference below starts with **when the advice applies** and the conditions you must confirm first. Measure under realistic load before changing production settings.

## Gate

Before changing a network knob or adding a pattern:

1. **Define the symptom and layer.** Connection churn? Tail latency? Throughput ceiling? RSS growth over connection lifetime? Overload collapse? Slow handshakes? Each maps to a different reference.
2. **Load test baseline** (`go-perf-workflow/references/benchmarking.md`): vegeta for constant rate + percentiles, wrk for max throughput, k6 for scenarios, tcpkali for raw TCP connection floods, iperf3 for socket buffer throughput.
3. **Profile under load**: CPU, heap, goroutine, block/mutex profiles (`go-perf-workflow/scripts/pprof-capture.sh` in `go-perf-workflow`), `go tool trace` (blocking in `fd.Read`/`fd.Write`), `GODEBUG=schedtrace=1000,netpoll=1,netdns=2` as relevant.
4. **Check the OS/container limits** first when connections fail or stall: `ulimit -n`, `net.core.somaxconn`, ephemeral ports, file descriptors, memory limit.
5. **Change one knob**, re-run the same load, compare p95/p99 + throughput + error rate + RSS.

## Routing

| Symptom / question | Reference |
|---|---|
| HTTP client/server latency, connection reuse, Transport fields, timeouts, response-body leak, buffers, framing, `net.Conn` vs `net/http` vs UDP, per-host clients | `references/http-client-server.md` |
| Serving thousands of concurrent connections, connection limits, OS tuning, deadlines/heartbeats, buffered writes at scale, scheduler/`GOMAXPROCS`/thread pinning | `references/connections-at-scale.md` |
| Service collapses under bursts, slow downstream, queue buildup, need backpressure/load shedding/circuit breakers/503 degradation | `references/resilience.md` |
| Memory/goroutines growing with long-lived connections (WebSocket/TCP streams), leak patterns, read/write deadlines, rate limiting, TCP flow control | `references/long-lived-connections.md` |
| Choosing/optimizing transport: raw TCP framing, HTTP/2, gRPC, QUIC/0-RTT, protocol trade-offs | `references/protocols.md` |
| `TCP_NODELAY`, `SO_REUSEPORT`, `SO_RCVBUF`/`SO_SNDBUF`, keepalives, `SOMAXCONN`, safe syscall wrapping; DNS resolver/caching; TLS session resumption/ciphers/ALPN/verification | `references/sockets-dns-tls.md` |
| Diagnosing hangs/tail latency across connection phases; too much connection logging; metrics/sampling/structured logging | `references/observability.md` |

## Scripts

```bash
scripts/loadtest.sh <url> [--rate 100] [--duration 30s] [--tool vegeta|wrk|k6]
scripts/net-debug.sh <command> [args...]     # runs with GODEBUG=netdns=2,netpoll=1 (override NETDEBUG)
```

- `loadtest.sh` picks an installed load tester (vegeta → constant rate + percentiles + histogram; wrk → max throughput; k6 → staged scenario) and prints install hints if none is present.
- For profiles: `go-perf-workflow/scripts/pprof-capture.sh`.
- External tools referenced by the guide: `vegeta`, `wrk`, `k6`, `tcpkali` (raw TCP floods: `tcpkali -m $'ping\n' -c 10000 --connect-rate=2000 --duration=60s 127.0.0.1:9000`), `iperf3` (raw socket-buffer throughput), `strace -c` (syscall counts on Linux).

## Source articles → references

| Guide article | Reference |
|---|---|
| `efficient-net-use.md` | `http-client-server.md` |
| `10k-connections.md`, `a-bit-more-tuning.md` | `connections-at-scale.md` |
| `resilient-connection-handling.md` | `resilience.md` |
| `long-lived-connections.md` | `long-lived-connections.md` |
| `tcp-http2-grpc.md`, `quic-in-go.md` | `protocols.md` |
| `low-level-optimizations.md`, `dns_performance.md`, `tls-for-speed.md` | `sockets-dns-tls.md` |
| `connection_observability.md` | `observability.md` |
| `bench-and-load.md`, `gc-endpoint-profiling.md`, `networking-internals.md` | `go-perf-workflow/references/{benchmarking,profiling}.md` + this skill's `connections-at-scale.md` |

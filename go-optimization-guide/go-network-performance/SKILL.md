---
name: go-network-performance
description: "Use when tuning or reviewing Go networked services: http.Client/Transport, connection reuse and churn, timeouts, 10K+ connections, slow clients or downstreams, overload, unbounded queues, circuit breakers, connection leaks, TCP/HTTP2/gRPC/QUIC, sockets, DNS, TLS."
category: performance
---

# Go network performance

Networking advice depends on workload, kernel, topology and hardware; measure under realistic load.

## Gate

1. Name the symptom: churn, tail latency, throughput ceiling, RSS growth, overload or slow handshakes.
2. Baseline with a load test (vegeta: fixed rate; wrk: max throughput; k6: scenarios; tcpkali: raw TCP).
3. Profile under load (CPU, heap, goroutine, block/mutex, `go tool trace`).
4. For connection failures or stalls, check OS/container limits first (`ulimit -n`, `somaxconn`, ephemeral ports, memory).
5. Change one thing, rerun the same load; compare p95/p99, throughput, errors and RSS.

## Routing

| Symptom / question | Reference |
|---|---|
| HTTP client/server, connection reuse, Transport, timeouts, response bodies | `references/http-client-server.md` |
| Thousands of connections, limits, buffered writes, `GOMAXPROCS` | `references/connections-at-scale.md` |
| Bursts, slow downstream, backpressure, load shedding, circuit breakers | `references/resilience.md` |
| Memory or goroutines growing with long-lived connections | `references/long-lived-connections.md` |
| TCP framing, HTTP/2, gRPC, QUIC | `references/protocols.md` |
| Socket options, keepalives, DNS, TLS | `references/sockets-dns-tls.md` |
| Which connection phase is slow; logging and metrics | `references/observability.md` |

## Scripts

Run from the user's project root (not the skill directory); `<skill-dir>` is the directory holding this file.

```bash
bash <skill-dir>/scripts/loadtest.sh <url> [--rate 100] [--duration 30s] [--tool vegeta|wrk|k6]
bash <skill-dir>/scripts/net-debug.sh <cmd> [args...]   # GODEBUG=netdns=2: which DNS resolver is used
bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh goroutine http://localhost:6060
```

`loadtest.sh` needs one of those tools installed and prints install hints otherwise.

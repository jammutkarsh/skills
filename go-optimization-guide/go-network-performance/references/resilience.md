# Resilience: load shedding, backpressure, circuit breakers, graceful degradation

Source: `docs/02-networking/resilient-connection-handling.md`.

Under bursts or downstream failure, unbounded queues/goroutines turn a slowdown into collapse. This article covers four mechanisms. Each has preconditions — adding them where overload cannot happen is usually unnecessary complexity; leaving them out where traffic spikes is a risk.

## When this file applies

- **Overload risk is real**: traffic bursts, fan-out, shared downstream dependencies, strict latency SLOs, multi-tenant/mixed-criticality traffic, gateways/proxies. The article frames overload handling as "an architectural mindset", with thresholds tuned from real metrics.
- **Skip / defer** when: low-traffic internal tool, no downstream fan-out, or a single bounded queue + ordinary timeouts already covers the failure modes. Do not bolt on dynamic buffers/circuit breakers without load evidence.

## 1. Circuit breakers (failure isolation)

**Applies when:** calls to a downstream dependency (service, DB, API) can fail slowly/degrade; without isolation, client goroutines pile up waiting, consuming threads/connections and cascading failure across services. Especially critical in distributed systems where fault domains span services.

States from the guide:

- **Closed** — requests flow; failures counted over a rolling window.
- **Open** — calls immediately return an error; no requests reach the target.
- **Half-Open** — a limited number of probe requests are allowed; enough successes close the circuit, any failure re-opens it.

The guide's sketch uses a sliding window of fixed time buckets for failures (a ticker rotates/reset buckets), atomic state, and `Allow()`/`Report(bool)` gates.

**Caveat (skill note) — the sketch is not production-ready:**
- `Report(success)` calls `cb.Allow()` again, which re-enters the gate and can increment `inFlightTrials` twice / reject reports; the caller already called `Allow()`.
- `cb.lastOpen` is a plain `time.Time` written under one branch and read in another without synchronization → data race with concurrent goroutines.
- State transitions and `Report` aren't one atomic decision; concurrent reports can reopen/close inconsistently.
- Use a maintained library (`sony/gobreaker`, `failsafe-go`, or proxy-level circuit breaking) or rewrite with a single mutex/atomic state machine and test under `-race`. Configure per dependency: failure threshold, reset timeout, half-open concurrency.

**Verify:** fault-injection test (dependency sleeps/errors), confirm open state short-circuits fast, half-open limits probes, `go test -race`, watch goroutine count/latency under failure.

## 2. Load shedding: passive vs active

**When load shedding is needed:** demand exceeds sustainable capacity (bursts, degraded downstream, partial failure); rejecting less important work protects critical capacity and tail latency. When traffic is bounded and capacity has headroom, it only adds complexity.

### Passive load shedding

Leverages natural limits: bounded queue/channel full → new requests are dropped/closed immediately. Zero telemetry/compute overhead, deterministic, coarse.

```go
requests := make(chan *Request, 1000)

func acceptLoop(ln net.Listener) {
    for {
        conn, err := ln.Accept()
        if err != nil { continue }
        req := &Request{conn: conn}
        select {
        case requests <- req:
            // queued
        default:
            conn.Close() // full: drop immediately
        }
    }
}
```

- **Use when:** latency-sensitive systems preferring quick rejection over queue buildup; first-line defense/fail-fast perimeter; queue size can be chosen from measurements.
- **Limits:** not sensitive to CPU/memory pressure or request priority; silent close gives clients no retry guidance (prefer HTTP 503 + Retry-After at HTTP layer).
- **Sizing matters:** the queue capacity is the policy. Too large = latency/backlog; too small = unnecessary drops.

### Active load shedding

Uses telemetry (CPU load, memory, request latency, custom KPIs) to proactively reject/defer traffic before queues overflow. A monitor flips an atomic shedding flag when CPU > threshold; accept path checks it and rejects.

- **Use when:** bursts are unpredictable, CPU-bound or mixed workloads, you need earlier rejection and finer prioritization; can calibrate thresholds.
- **Costs/risks:** more complex/expensive than passive; thresholds need careful calibration to avoid false positives and oscillation (hysteresis/smoothing help — skill note); telemetry sampling interval introduces lag.
- **Verify:** load test near/over capacity, confirm shedding triggers before saturation, no flapping, and critical traffic survives.

## 3. Backpressure strategies

**Core idea:** bound how much work can be queued/in-flight so fast producers can't overwhelm slower consumers. Choose by traffic pattern and latency/throughput goals.

### Buffered channel backpressure

Fixed-capacity channel; producer blocks when full, naturally throttling to consumer pace. No extra logic.

- **Use when:** traffic volume consistent and processing time predictable; pipelines/services where blocking upstream is acceptable.
- **Sizing:** too small → frequent stalls; too large → uneven latency, poor GC behaviour, head-of-line blocking. Size from throughput metrics + latency tolerance.
- Code: `requests := make(chan *Request, 500); requests <- req` blocks when full.

### Timeouts and context cancellation on enqueue

Bound how long a request may wait (e.g. 50 ms):

```go
ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
defer cancel()
select {
case requests <- req:
case <-ctx.Done():
    req.conn.Close() // drop or fallback
}
```

- **Shorter timeouts** (50 ms) → fairness, predictable tail latency, quick rejection, slightly lower throughput under temporary congestion.
- **Longer timeouts** (200 ms) → absorb spikes/throughput, but higher tail latency and resource exhaustion under sustained overload.
- Guide's guidance: for most high-volume services, **shorter timeouts combined with passive load shedding** lead to better stability/UX.
- Propagate context deadlines across service boundaries.

### Dynamic buffer sizing (elastic queues)

Grow buffer when usage > threshold (e.g. 80%), shrink when low, up to min/max, by swapping channels under a mutex and draining old into new.

- **Use when:** highly variable bursts where you want elasticity without over-allocating steady-state memory; you can maintain and test the resizing logic.
- **Caveat (skill note) — the guide's sketch is racy:** `Enqueue` grabs `db.ch` under the lock then sends outside it; `Dequeue` reads `db.ch` without the lock while `monitor` swaps it; items sent to the old channel after draining can be lost or block forever, and a sender blocked on `ch <- req` may never be seen by the drain loop. Treat as a sketch; prefer fixed bounded queues with metrics + autoscaling unless you can prove and load-test a correct design. Elasticity belongs in fleet autoscaling for most systems.

## 4. Graceful rejection and degradation

- **HTTP-level rejection**: when overloaded, return `503 Service Unavailable` with `Retry-After` (e.g. `5` seconds) instead of opaque timeouts/TCP resets. Protocol-compliant, tells clients/load balancers to back off, reduces retry storms. Best at the perimeter (API/gateway/load balancer) and early in the chain; add structured observability to correlate rejections with capacity.
- **Feature degradation**: under high load, return a leaner response (omit analytics/personalization/dynamic sections) while preserving critical functionality; reduces per-request CPU/I/O, maintains perceived uptime. Validate degraded modes as rigorously as normal ones to avoid silent data loss/inconsistency.

## Choosing the mechanism

| Condition | Mechanism |
|---|---|
| Slow/failing downstream causing goroutine pile-up and cascade | Circuit breaker + client timeouts |
| Local queue full / accept loop flooded | Passive load shedding (bounded channel + non-blocking send/close) |
| CPU/memory saturation before queues fill; bursty unpredictable traffic | Active load shedding from telemetry (with calibration) |
| Producer outpaces consumer in a pipeline | Bounded buffered channels (blocking) or enqueue timeouts |
| Fan-out to slow clients | Per-client bounded queues + write deadlines + selective drops; TCP flow control alone is not enough (`long-lived-connections.md`) |
| Overloaded HTTP edge | 503 + Retry-After, optional degraded responses |

## Verify with tools

- Load tests: ramp past capacity (`vegeta -rate ...`, `wrk`, `k6` stages), watch p95/p99, error rate, reject ratio, CPU/RSS, goroutine count.
- pprof: CPU/heap/goroutine/block/mutex under overload; check goroutines aren't piling in `semacquire`/channel sends.
- `go test -race` for the breaker/shedder/buffer code; unit tests for state transitions and concurrency invariants.
- Dashboards: track shedding rate, breaker state, queue depth/latency, retries. Thresholds must come from your metrics, not copied constants.
- `goleak` for monitor ticker goroutines (they must stop on shutdown).

## Caveats / pitfalls

- Threshold numbers in the guide (`1000` queue, `50 ms`, `10 s` reset, `3` probes, CPU threshold) are illustrative; tune from data.
- Passive `conn.Close()` drops without HTTP semantics; for HTTP services prefer returning 503 + Retry-After at the handler/middleware layer so clients can retry intelligently.
- Combating overload by only increasing buffers/timeouts usually moves the crash; shedding/backpressure is about **rejecting early**. Pair shorter enqueue timeouts with bounded queues.
- Circuit breakers must be per dependency and must not swallow errors silently; emit metrics/events for state changes.

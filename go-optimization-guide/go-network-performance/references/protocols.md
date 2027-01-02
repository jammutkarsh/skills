# Transport and protocol choices: TCP framing, HTTP/2, gRPC, QUIC

Sources: `docs/02-networking/tcp-http2-grpc.md`, `docs/02-networking/quic-in-go.md`, plus the protocol table in `efficient-net-use.md`.

Choose the protocol by requirements (latency, throughput, contract, streaming, network quality, ecosystem), not by "fastest on paper". All options have costs the benchmarks don't show.

## When to use each protocol (from the guide's "Choosing the Right Protocol")

- **REST/gRPC, general APIs** → `net/http` (tuned `http.Transport` under load).
- **HTTP/2 via `net/http`** → public APIs and general web services/internal APIs: connection reuse, multiplexing, good performance without a full RPC stack.
- **gRPC** → internal APIs and microservices: strong typed contracts (Protobuf), streaming, deadlines/cancellation/metadata/error reporting, flow control; slightly more latency/CPU/memory than raw HTTP/2 due to serialization, usually the sweet spot once tooling exists.
- **Raw TCP with custom framing** → lowest latency/overhead and full control; low-latency systems/trading-like or internal binary protocols where both ends are controlled; you build framing, multiplexing, flow control, metadata, error handling yourself.
- **QUIC (`quic-go`)** → real-time, mobile-first and lossy/unpredictable networks (LTE/Wi-Fi roaming, IoT, satellite), where head-of-line blocking, handshake latency and connection continuity matter.
- **UDP** → fire-and-forget telemetry, heartbeats, game state updates (no ordering/reliability/session).

## Raw TCP with length-prefix framing

TCP is a byte stream without message boundaries: three logical messages can arrive segmented/merged arbitrarily (`[msg1_part][msg2][msg3_part]`). You must frame. Common choice: 4-byte big-endian length header + payload.

```go
func writeFrame(conn net.Conn, payload []byte) error {
    buf := make([]byte, 4+len(payload))
    binary.BigEndian.PutUint32(buf[:4], uint32(len(payload)))
    copy(buf[4:], payload)
    _, err := conn.Write(buf)
    return err
}

const maxFrame = 1 << 20 // set per protocol

func readFrame(conn net.Conn) ([]byte, error) {
    lenBuf := make([]byte, 4)
    if _, err := io.ReadFull(conn, lenBuf); err != nil { return nil, err }
    frameLen := binary.BigEndian.Uint32(lenBuf)
    if frameLen > maxFrame { // the peer controls this value
        return nil, fmt.Errorf("frame of %d bytes exceeds %d", frameLen, maxFrame)
    }
    payload := make([]byte, frameLen)
    if _, err := io.ReadFull(conn, payload); err != nil { return nil, err }
    return payload, nil
}
```

Other framing options: delimiter-based (`\n`, `\0`; simple but fragile if delimiter appears in payload), fixed-size (simple allocation, only for fixed messages), self-describing (Protobuf/ASN.1 embedded length/type — richer but more parsing/schema).

**Costs / when not to use raw TCP:** no built-in concurrency management, request multiplexing (one message in flight per connection unless you build coordination — clients open multiple connections for parallelism), flow control (no backpressure signal → fast sender can overwhelm slow receiver's memory) or structured metadata (types, compression flags, trace context — embed yourself); errors are ad hoc (malformed frames/lengths → resets/inconsistent state). Manageable only when both ends are fully controlled and well understood; in broader production contexts with multiple teams/evolving requirements/untrusted clients the risk is significant. Requires strict validation of lengths.

Performance: lowest latency (minimal overhead), excellent throughput, very low CPU/memory overhead.

## HTTP/2 via `net/http`

- Go's `net/http` automatically serves HTTP/2 over TLS via ALPN since Go 1.6 (`ListenAndServeTLS` is enough; no extra config). Frames (`HEADERS`, `DATA`, `END_STREAM`), multiplexing, HPACK header compression, flow control are handled for you.
- Streams share one TCP connection without blocking each other (at the HTTP/2 layer; TCP-level loss still head-of-line blocks at transport).
- Best for general-purpose web services/internal APIs where predictable latency, connection reuse and solid concurrency handling matter more than raw protocol minimalism.

Performance insights from the guide: latency slightly higher than raw TCP (framing/compression overhead) but stable due to multiplexing/persistent connections; high throughput under concurrent load; moderate CPU/memory overhead (header processing, TLS, flow control).

```go
func handler(w http.ResponseWriter, r *http.Request) {
    payload, err := io.ReadAll(r.Body)
    if err != nil { http.Error(w, "invalid request", http.StatusBadRequest); return }
    defer r.Body.Close()
    // process...
    w.WriteHeader(http.StatusOK)
    w.Write([]byte("processed"))
}
server := &http.Server{Addr: ":8080", Handler: http.HandlerFunc(handler)}
log.Fatal(server.ListenAndServeTLS("server.crt", "server.key")) // enables HTTP/2 via ALPN
```

(For h2c or custom TLS setups, configure `NextProtos`/`Protocols` explicitly — see `sockets-dns-tls.md`.)

## gRPC

gRPC = HTTP/2 + Protobuf + generated stubs + deadlines/cancellation/metadata/standard errors/streaming with backpressure. Contract-first `.proto` definitions. Performance: slightly higher latency than raw HTTP/2 due to serialization; high throughput from efficient Protobuf encoding + HTTP/2 multiplexing; higher CPU/memory than HTTP/2 due to encoding/temporary allocations.

## QUIC (via `quic-go`)

QUIC runs over UDP with TLS 1.3 integrated (not DTLS), multiplexed independent streams, per-packet encryption, connection IDs decoupled from IP/port, 0-RTT for resumed connections, pluggable congestion control (Cubic/BBR).

**Use QUIC when:** mobile clients, lossy links, network switching (Wi-Fi ↔ cellular), latency-sensitive real-time systems, many parallel streams where TCP head-of-line blocking hurts. **Skip when:** your network is reliable/low-loss and HTTP/2/TCP already meets targets, ecosystem/tooling maturity matters, or you need features not implemented in the library.

Key properties from the guide:

- **No TCP head-of-line blocking:** loss on one stream doesn't stall other streams (per-stream flow control/recovery).
- **Faster loss recovery:** packet-number ACKs with ACK ranges always enabled (TCP SACK optional), RTT-based loss detection, packet-level retransmission; ACKs encrypted.
- **Handshake:** TLS 1.3 integrated; 1-RTT setup, 0-RTT for repeated connections (data sent before handshake completes).

  **0-RTT warning:** early data can be replayed by an attacker; restrict 0-RTT to idempotent operations/trusted clients (or application-level replay protection). Good for gaming, VoIP, financial feeds where the latency win matters.

```go
// quic-go sketch (full source: docs/02-networking/src/quic_server.go in the upstream guide repo)
listener, err := quic.ListenAddr("localhost:4242", tlsConf, quicConf)
if err != nil { return err }
for {
    conn, err := listener.Accept(ctx)
    if err != nil { return err }
    go func() {
        for {
            stream, err := conn.AcceptStream(ctx)
            if err != nil { return } // connection closed
            go handleStream(stream) // independent per stream
        }
    }()
}
```

- **Connection migration:** protocol uses connection IDs so sessions survive address changes. In `quic-go` v0.52.0 (as of the guide): **NAT rebinding/passive migration works** (same connection ID, client IP/port changes), **active interface switching is not implemented** (needs PATH_CHALLENGE/PATH_RESPONSE path validation). **Caveat (skill note):** check current quic-go release notes; capabilities change.
- Trade-offs: userspace implementation cost; UDP may be blocked/throttled on some networks; kernel QUIC is in development; debugging/tooling less mature than TCP.

## Verify with tools

- Benchmark transports on your workload and network conditions — the guide's `tcp-http2-grpc`/`quic` articles are qualitative comparisons (no single numeric table); measure latency (p50/p99), throughput, CPU/memory per request, connection setup time (e.g. `go test -bench` with `net.Pipe`/real sockets + load tests).
- Under lossy networks, simulate with `tc netem` (Linux) and compare TCP vs QUIC tail latency.
- `go tool trace`/pprof under load; check HTTP/2 stream multiplexing (`GODEBUG=http2debug=...` for h2 debugging).
- Ensure `go test -race` and fuzz/robustness tests around framing/parsing.

## Caveats / pitfalls

- **Caveat (skill note):** bound any peer-supplied length before allocating, and use `io.ReadFull` (not a single `Read`) for headers and payloads.
- **Caveat (skill note):** HTTP/2 minimizes HTTP-level head-of-line blocking, but packet loss still blocks TCP delivery; HTTP/3 (QUIC) is the fix at transport level.
- **Caveat (skill note):** gRPC streaming has its own flow control and max message size defaults; tune `MaxRecvMsgSize`/concurrency limits if large messages; handle an expired deadline (`DEADLINE_EXCEEDED`) separately from a caller cancel (`CANCELLED`).
- Don't choose raw TCP or QUIC for performance-by-reputation: the guide's own framing is "what's right depends entirely on where performance matters and how much complexity you want to own."
- QUIC 0-RTT must not carry non-idempotent actions; connection migration isn't full roaming in quic-go (at the cited version).

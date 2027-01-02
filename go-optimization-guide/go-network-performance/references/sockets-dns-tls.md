# Socket options, DNS, and TLS tuning

Sources: `docs/02-networking/low-level-optimizations.md`, `dns_performance.md`, `tls-for-speed.md`.

All three layers are easy to over-tune. The guide's own warnings: socket settings "depend entirely on your workload, network path, and how the application behaves under real conditions… test and measure it yourself"; DNS caching "can leave you serving stale records"; TLS defaults are already secure and fast for most apps.

## When to use these knobs (conditions from the guide)

- **Socket options:** when profiling/load tests show the socket layer limits throughput/latency (10K+ connections, high-concurrency bursts, latency-sensitive small messages, long-fat links). Don't change socket defaults without testing: "what works elsewhere might hurt here." Use `SO_REUSEPORT` for multi-process/multi-thread listeners, buffer sizing from bandwidth-delay product measurements, keepalives tuned for services that need faster dead-peer detection (and coordinated with LB timeouts), `SOMAXCONN` for connection bursts.
- **DNS:** when lookups are repeated/hot, latency-sensitive services need deterministic resolution, or dynamic environments break long-lived connections; cache/pre-resolve only when endpoints are stable enough and you tune TTLs to how often they change (stale records are the cost). Use `PreferGo`/custom resolvers when you need to bypass an unreliable system resolver or pin a faster nameserver, accepting compatibility trade-offs (no LDAP/mDNS/nsswitch oddities).
- **TLS:** session resumption/connection reuse first (always worth it when handshakes repeat), `MinVersion` sanity, `NextProtos`/ALPN when custom TLS servers need protocol negotiation, ECDSA certs for verification cost; override cipher suites only for a concrete compatibility/security reason; certificate-verification caching only with a security review (the guide's snippet is explicitly not production-ready).

## Socket options (Linux/Unix)

Apply only when profiling/load tests show the socket layer limits throughput or latency. Set options before bind/connect via `net.ListenConfig.Control` / `net.Dialer.Control` (they run on the raw fd at creation):

```go
lc := net.ListenConfig{
    Control: func(network, address string, c syscall.RawConn) error {
        var sockErr error
        if err := c.Control(func(fd uintptr) {
            // golang.org/x/sys/unix: syscall.SO_REUSEPORT is undefined on linux/amd64.
            sockErr = unix.SetsockoptInt(int(fd), unix.SOL_SOCKET, unix.SO_REUSEPORT, 1)
        }); err != nil {
            return err
        }
        return sockErr // don't ignore the setsockopt error
    },
}
ln, err := lc.Listen(context.Background(), "tcp", ":8080")
```

- **`TCP_NODELAY` (disable Nagle):** Nagle holds small writes until data/ACK; bad for latency-sensitive small messages (gaming, trading, real-time). **Caveat (skill note):** Go's `net` package already enables `TCP_NODELAY` by default (`(*net.TCPConn).SetNoDelay` default is true); you only need `tcpConn.SetNoDelay(true)` for raw sockets/custom dialers where it wasn't set.
- **`SO_REUSEPORT`:** multiple sockets/processes bind the same port; kernel distributes new connections across their accept queues (by 4-tuple hash/round-robin), avoiding a single accept queue and user-space dispatcher. Use when: multi-process/multi-thread servers accepting in parallel (combined with GOMAXPROCS), high-performance servers with worker processes, fault tolerance where another process keeps serving if one dies. Set before bind in `ListenConfig.Control`. Platform: Linux/BSD; not Windows; Go doesn't expose it in `net` stdlib.
- **`SO_RCVBUF` / `SO_SNDBUF`** (`TCPConn.SetReadBuffer`/`SetWriteBuffer`): kernel buffers smooth bursts and pace reads/writes. Too small → frequent wakeups/CPU/syscall churn and limited throughput; too large → wasted memory, queued packets add latency during congestion. Defaults are often ~128–256 KB on Linux (varies with kernel autotuning). Increase for high-bandwidth or long-RTT (high bandwidth-delay product = bandwidth × RTT) links — sometimes megabytes — and test step by step under load (`iperf3`, app profiles/metrics) until gains level off. Don't copy values.
- **TCP keepalives:** detect dead peers promptly and release resources. Go enables them on dialed and accepted TCP connections with 15 s idle, 15 s interval, 9 probes; the often-quoted ~2 h idle is the OS default for raw sockets. Server-side services behind load balancers/unreliable links often use ~30–60 s idle, 10–15 s interval, 3–5 probes — operational practice, **not RFC values**; aggressive tuning adds traffic and false positives on congested links. Go: `SetKeepAlivePeriod(d)` sets the idle time only; set idle, interval and count with `net.KeepAliveConfig{Enable: true, Idle: 60 * time.Second, Interval: 10 * time.Second, Count: 5}` (Go 1.23+) via `(*net.TCPConn).SetKeepAliveConfig`, `net.Dialer.KeepAliveConfig` or `net.ListenConfig.KeepAliveConfig`. No raw syscalls needed.
- **`SOMAXCONN` backlog:** max pending connections for listening sockets; when full, kernel refuses/drops SYNs (`ECONNREFUSED`) under bursts (failover/peak). Defaults on Linux often 128 or 4096. Raise at system level: `sysctl -w net.core.somaxconn=4096` (Go can't set this alone on Linux; `listen()` backlog argument is clamped to somaxconn). Especially relevant for accept loops that are slow to drain (10K connections).
- **Wrapping syscalls safely:** use `syscall.RawConn.Control(func(fd uintptr){...})`; check errors; set options at socket creation (before bind/use), not later.

## DNS performance

- **Two resolvers:** pure-Go resolver (reads `/etc/resolv.conf`, talks to nameservers directly; self-contained static binary; simpler, no libc/cgo overhead; can struggle with exotic/custom DNS) vs **cgo resolver** (delegates to libc/OS resolver; better compatibility with LDAP/multicast DNS/`nsswitch`; overhead from C calls; can have thread-safety/predictable-latency issues; dynamically links `libc` so unsuitable for scratch containers). Force with `GODEBUG=netdns=go|cgo`; `GODEBUG=netdns=2` prints which one each lookup uses.
- **Go has no built-in application DNS cache.** OS/cloud layers often cache (macOS `mDNSResponder`, Windows DNS Client, Linux `systemd-resolved`/`nscd`, cloud caching resolvers), but visibility/control over TTLs is limited; on Linux without a local cache, every lookup hits the network. Application caching (e.g. go-cache with TTL) or a local caching resolver (dnsmasq/Unbound) can cut repeated round trips.
- **When to cache/pre-resolve:** many lookups to the same names in a distributed/microservice architecture; latency-sensitive services; fixed sets of endpoints that rarely change. **Risks:** stale records and fragile failover when IPs change; tune TTLs to how often your targets change. For dynamic environments (Kubernetes service IPs changing), keep-alive connections keep using old endpoints — plan connection expiry or refresh logic.
- **Pre-resolve at startup** for fixed endpoints (resolve once, dial IP) to remove per-dial lookup overhead; add a background refresh goroutine to handle address changes. **Custom dialer `Resolver`** can pin a dedicated fast nameserver or bypass an unreliable system resolver:

  ```go
  var dialer = &net.Dialer{
      Timeout: 5 * time.Second, KeepAlive: 30 * time.Second,
      Resolver: &net.Resolver{
          PreferGo: true,
          Dial: func(ctx context.Context, network, address string) (net.Conn, error) {
              return net.Dial(network, "8.8.8.8:53")
          },
      },
  }
  ```

- **Measure:** time every lookup (`start := time.Now(); net.LookupIP(...); record(time.Since(start))`), track p95/p99 not just averages; `GODEBUG=netdns=2` shows resolver choice only (no timings or retries), so time lookups in code (`httptrace.ClientTrace` `DNSStart`/`DNSDone` for HTTP). Check `/etc/resolv.conf` timeout/retry values; local caching resolver; DoH/DoT add encryption latency. (And remember HTTP transports reuse connections, so DNS only happens on new connections — see `http-client-server.md`.)

## TLS for speed

TLS cost is dominated by the **handshake** (two round trips on TLS 1.2; certificate verification, asymmetric crypto). Optimization order:

1. **Reuse connections + session resumption.** Session tickets let the client resume without full asymmetric key exchange, eliminating at least one RTT and expensive crypto. Go servers issue tickets by default (`SessionTicketsDisabled: false`), but Go clients, `http.Transport` included, do not resume until you set `tls.Config.ClientSessionCache` (e.g. `tls.NewLRUClientSessionCache(64)`). The guide shows `SessionTicketKey: [32]byte{...}` to persist/rotate keys across instances.

   **Caveat (skill note):** modern Go auto-generates and rotates session ticket keys in memory; a manually set `SessionTicketKey` is legacy/shared-secret style. For a fleet behind a load balancer, resumption across instances needs a deliberate shared-key/custom mechanism (or rely on TLS 1.3 PSK tickets handled by your LB); rotate keys periodically and consider `tls.Config` defaults first. Session resumption is also the standard safe way to avoid repeated mTLS client-cert verification cost.

2. **Cipher suites.** Prefer ECDHE for forward secrecy/performance, AES-GCM (hardware-accelerated on modern CPUs) over AES-CBC, ECDSA certs (smaller/lower verify cost) over RSA; ChaCha20 where AES acceleration is lacking. **Caveat (skill note):** Go's default TLS config already picks secure, fast suites — `CipherSuites` only configures TLS 1.0–1.2 (order ignored, TLS 1.3 suites are fixed and not configurable) and `PreferServerCipherSuites` is deprecated and ignored (verified in current Go docs). Only override `CipherSuites` for a concrete compatibility/security reason; don't copy the guide's hard-coded list as a "speed-up".

3. **ALPN via `NextProtos`.** Tells the server's protocol preference during the handshake (e.g. `[]string{"h2", "http/1.1"}`) so clients and servers agree on HTTP/2 without extra round trips/downgrades. `http.Server.ListenAndServeTLS` sets up HTTP/2 automatically; explicit `NextProtos` matters for custom `tls.Config` servers/proxies. Order is the server's preference.

4. **Certificate verification cost.** Asymmetric verification is CPU-heavy; prefer ECDSA certificates; cache validated certificate chains cautiously. Go's mTLS client-cert verification can be amortized via session resumption. The guide's `cachedCertVerifier` (`VerifyPeerCertificate` caching leaf fingerprint in `sync.Map`) is explicitly **"should not be used in production as-is"**. **Caveat (skill note):** caching verification outcomes by fingerprint must still account for certificate expiry/revocation and policy changes; skipping chain verification because a fingerprint was seen before is a security risk. Prefer session resumption over hand-rolled verification caches.

5. **TLS config sanity** (guide's consolidated example, adjusted for current Go): `MinVersion: tls.VersionTLS12` (or 1.3), leave `CurvePreferences` unset (setting it replaces the defaults, so a classical-only list like the guide's drops the post-quantum hybrid key exchange), `SessionTicketsDisabled: false`, `NextProtos: []string{"h2", "http/1.1"}`. Version note: Go 1.25's TLS handshake throughput improved ~58% since Go 1.23 (per version tracking) — a Go upgrade can beat hand-tuning.

## Verify with tools

- Load test before/after (`bash <skill-dir>/scripts/loadtest.sh`); measure handshake latency separately (`connection_observability.md`) and total p99/throughput.
- pprof CPU under load: TLS handshake frames (`crypto/tls.(*Conn).Handshake`, key exchange, certificate verification) vs application frames; allocations from handshakes.
- `go tool trace` for connection blocking; `GODEBUG=netdns=2` for which resolver is used.
- Socket buffers: `iperf3` raw throughput, `ss -tmi` (Linux) for buffer/queue stats; `sysctl`/`/proc/sys/net` for somaxconn; keepalive behavior via `ss -to`.
- Test resumption (TLS 1.3 tickets arrive after the handshake, so send a request and keep reading): `printf 'GET / HTTP/1.0\r\n\r\n' | openssl s_client -tls1_3 -connect host:port -ign_eof -sess_out sess.pem`, then the same with `-sess_in sess.pem` and look for `Reused`. Or a Go client with `ClientSessionCache`, checking `tls.ConnectionState.DidResume`.
- Run `go test -race` for custom listener/connection wrappers and confirm TLS config passes security review (don't disable verification for speed).

## Caveats / pitfalls

- Socket options and sysctls are OS/version-specific; examples are Linux. On macOS many options don't exist or behave differently; containers may block sysctls.
- The `Control` callback may run for IPv4/IPv6 sockets and dual-stack listeners; handle errors from `SetsockoptInt` and check the network family when setting family-specific options (`IPPROTO_TCP` vs `IPPROTO_IPV6`).
- Don't set keepalive intervals extremely low (>false positives, extra traffic); coordinate with load balancer idle timeouts (e.g. ALB/NLB) so neither side kills connections unexpectedly.
- DNS `PreferGo` changes resolver behavior (ignores some libc-only features like LDAP/mDNS/`nsswitch` custom sources); test resolution in your environment. Changing `/etc/resolv.conf` inside a container may not affect the host resolver if cgo is used.
- TLS hands-on tuning usually yields less than connection reuse, session resumption, and keeping Go updated — start there.

# Go Performance Skills (derived from Go Optimization Guide)

A suite of six agent skills distilled from the **Go Optimization Guide** ([goperf.dev](https://goperf.dev), source repo [`astavonin/go-optimization-guide`](https://github.com/astavonin/go-optimization-guide): `docs/01-common-patterns`, `docs/02-networking`, `docs/03-version-tracking`, and the perf-measurement blog post). The guide's articles are not vendored here; every reference cites the source file it came from.

**Design premise:** the guide has explicit **"When to use / When to avoid"** conditions for its patterns. These skills keep those lists up front and strict: read the conditions first, require measurement evidence, apply the minimal change, then verify. Every reference ends with tools you can run; every addition or correction beyond the article text is labelled **Caveat (skill note)**.

Snapshot: derived from guide commit `e2e3eec` (Go 1.24–1.27 data), skills written 2026-12-27. This folder is the suite's home in the `jammutkarsh/skills` repository.

## Skills

| Skill | What it is for | References |
|---|---|---|
| `go-perf-workflow` | **Start here.** The measure → profile → change one → verify loop, the evidence gate before applying any pattern, benchmarking/load-testing hygiene, profiling & GODEBUG diagnostics, review checklist, and known accuracy notes/corrections across the guide | 3 (`benchmarking`, `profiling`, `review-checklist`) |
| `go-memory-efficiency` | Allocations & GC: `sync.Pool`, slice/map preallocation, struct field alignment/false sharing, interface boxing, zero-copy/`mmap`, GC tuning (GOGC/GOMEMLIMIT/weak), stack allocation & escape analysis | 7 pattern references |
| `go-concurrency-efficiency` | Worker pools & sizing, atomics vs mutexes, lazy init (`sync.Once`/`OnceValue`/`OnceValues`), immutable data sharing (`atomic.Pointer`), context management | 5 pattern references |
| `go-io-efficiency` | `bufio` buffering (sizing, flush rules) and batching (durability, timing, memory trade-offs) | 2 pattern references |
| `go-network-performance` | `net/http` & `net.Conn` tuning, connection lifecycle, 10K+ connections, `GOMAXPROCS`/scheduler, resilience (backpressure, load shedding, circuit breakers, graceful degradation), long-lived connection leaks, TCP/HTTP2/gRPC/QUIC, socket options, DNS, TLS, connection observability | 7 references |
| `go-build-and-versions` | Compiler/linker flags, static builds, `-X` injection; Go 1.24–1.27 version performance findings (including the Go 1.27 `encoding/json` encode regression) | 2 references |

Each skill directory holds a SKILL.md, `references/` and `scripts/`. Install all six: they call each other's scripts and references through sibling paths.

### How the condition discipline works

1. **Gate** (in every SKILL.md and in `go-perf-workflow`): apply a pattern only when it is on a hot path, evidence (benchmark/profile/load test) points at it, the pattern's own "when to use" conditions hold and its "when to avoid" conditions do not, the win exceeds noise, and you can verify it.
2. **Each reference opens with the article's own conditions**: "When to use … (from the guide)" and "When to avoid … (from the guide)" — kept faithful to the source, followed by a decision check, how-to, verification tools, guide evidence, and caveats.
3. **Tools are wired in**, not just named: scripts wrap `fieldalignment`/`betteralign`, `prealloc`, `staticcheck`, `go vet`, `go build -gcflags=-m`, `benchstat`, `pprof`, load testers, plus local demo benchmarks for buffering/batching and JSON v1 vs v2.

### Known guide corrections baked in

Recorded in `go-perf-workflow/references/review-checklist.md` ("Accuracy notes") and in each relevant reference. Highlights:

- `tls.Config.PreferServerCipherSuites` is deprecated/ignored; `CipherSuites` only covers TLS 1.0–1.2 (order ignored; TLS 1.3 suites fixed). Rely on defaults; session resumption is the real win.
- Go enables `TCP_NODELAY` by default (`net.TCPConn.SetNoDelay` default true).
- `http.Transport` pools per scheme+host; sharing an `http.Client` across hosts is normal (split for different limits/timeouts/TLS configs).
- A new `net.Dialer` per request does not force fresh DNS while keep-alive connections are reused.
- The circuit-breaker, dynamic-buffer and atomic-init sketches in the articles have races/liveness issues; use libraries / `sync.Once` / fixed bounded queues and test with `-race`.
- `x/exp/mmap.ReadAt` is syscall avoidance, not zero-copy; true zero-copy needs direct mapped-page access (`unix.Mmap`) and only pays when memory-bound.
- `fieldalignment`'s own help says its diagnostics "very rarely indicate a significant problem"; align when structs are numerous/cache-sensitive, not mechanically. False sharing gain measured 3–6%.
- Over-preallocation can be slower/heavier (the C++-habits blog result); preallocate when size is known/predictable.
- `-ldflags="-s -w"` shrinks binaries by stripping symbols/DWARF; it is not a runtime speedup and hurts Delve, `perf` and pprof disassembly (Go's own pprof profiles still work).
- `context.WithValue` string keys are flagged by staticcheck SA1029; use an unexported typed key.
- Modern Go typed atomics (`atomic.Int64`, `atomic.Bool`, `atomic.Pointer[T]`), `sync.OnceValue/OnceValues` (1.21+), `weak` (1.24+).

## Directory layout

```
go-optimization-guide/
├── README.md
├── evals/{evals.json,run.py}
├── go-perf-workflow/{SKILL.md,references/{benchmarking,profiling,review-checklist}.md,scripts/{bench.sh,pprof-capture.sh}}
├── go-memory-efficiency/{SKILL.md,references/{object-pooling,memory-preallocation,struct-alignment,interface-boxing,zero-copy,gc-tuning,stack-escape}.md,scripts/memory-check.sh}
├── go-concurrency-efficiency/{SKILL.md,references/{worker-pools,atomics-vs-locks,lazy-init,immutable-sharing,context}.md,scripts/{concurrency-check.sh,sched-trace.sh}}
├── go-io-efficiency/{SKILL.md,references/{buffering,batching}.md,scripts/io-bench.sh}
├── go-network-performance/{SKILL.md,references/{http-client-server,connections-at-scale,resilience,long-lived-connections,protocols,sockets-dns-tls,observability}.md,scripts/{loadtest.sh,net-debug.sh}}
└── go-build-and-versions/{SKILL.md,references/{compiler-flags,version-performance}.md,scripts/{binsize.sh,json-bench.sh}}
```

## Scripts (what the agent runs)

All scripts are bash. Run them from your Go project root as `bash <skill-dir>/scripts/x.sh ./...`, where `<skill-dir>` is the installed skill directory; from the skill directory itself, `./...` does not resolve to your module.

| Script | What it does | Tools / auto-install |
|---|---|---|
| `go-perf-workflow/scripts/bench.sh` | `go test -bench -benchmem -count=10`, saves raw output, summarizes with `benchstat`; `-c old.txt new.txt` compares two runs | installs `benchstat` into `${XDG_CACHE_HOME:-~/.cache}/goperf-tools/<go version>/bin` on demand |
| `go-perf-workflow/scripts/pprof-capture.sh` | captures CPU/heap/allocs/goroutine/block/mutex/trace from a pprof endpoint; prints `-top` or next command | needs `curl` + `go tool pprof` |
| `go-memory-efficiency/scripts/memory-check.sh` | `all` / `alignment [--fix]` / `prealloc` / `pool` / `escape [--detail]` | `fieldalignment`/`betteralign`, `prealloc -forloops`, `staticcheck SA6002`, `go vet copylocks`, `go build -gcflags=-m`; auto-installs into the tool cache |
| `go-concurrency-efficiency/scripts/concurrency-check.sh` | `static` (go vet atomic/copylocks/lostcancel + staticcheck SA6002/SA1029/SA1012/SA2000/SA2003) / `race` / `all` | staticcheck auto-install |
| `go-concurrency-efficiency/scripts/sched-trace.sh` | runs a command with `GODEBUG=schedtrace=1000,scheddetail=1` | bundled Go |
| `go-io-efficiency/scripts/io-bench.sh` | local demo benchmarks: unbuffered vs `bufio.Writer` 10k file writes; unbatched vs batched writes | bundled Go (temp module, cleaned up) |
| `go-network-performance/scripts/loadtest.sh` | HTTP load test with first available tool (`vegeta` at a fixed rate → `wrk` at max throughput → `k6`), prints install hints otherwise | external tools, optional |
| `go-network-performance/scripts/net-debug.sh` | runs a command with `GODEBUG=netdns=2` (which DNS resolver is used) | bundled Go |
| `go-build-and-versions/scripts/binsize.sh` | builds a main package default vs `-ldflags="-s -w"`, reports size/delta | bundled Go |
| `go-build-and-versions/scripts/json-bench.sh` | benchmarks `encoding/json` v1 and (if available) v2 Marshal/Unmarshal for small/medium payloads | bundled Go (temp module) |

**Tool cache details:** `memory-check.sh`, `concurrency-check.sh` and `bench.sh` install missing tools into `${GOPERF_TOOLS_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/goperf-tools/<go version>/bin}` (never into your system dirs). Set `GOPERF_NO_INSTALL=1` to disable auto-install. The scripts prefer their own cache over system binaries because older global copies can break against newer Go export data (observed: staticcheck 2026.2.1 fails on Go 1.27 with "export data version 5 > maximum supported version 4"; prealloc v1.1.0 fails with `package "fmt" without types`). The cache builds fresh tools with the current toolchain; for prealloc it rebuilds the cached module with current `golang.org/x/tools`.

**Verified locally on:** Go 1.27.5, darwin/arm64 (Apple M3) — `bench.sh`, `pprof-capture.sh`, `memory-check.sh` (all subcommands incl. `--fix`), `concurrency-check.sh`, `io-bench.sh`, `binsize.sh`, `json-bench.sh`, and `loadtest.sh` (both the no-tool install hints and the vegeta path against a local HTTP server), plus `bash -n` on every script.

## Evals

`evals/evals.json` has 14 prompts across the six skills, each with an expected output and assertions. Run them with:

```bash
python3 go-optimization-guide/evals/run.py            # --only 3,11 for a subset, --model to change model
```

The runner copies these six skills into a temporary plugin and runs each prompt through `claude -p` with Bash, Edit, Write and Agent disallowed. It reports which skill was invoked, saves every answer, and runs four should-not-trigger prompts. It does not grade answers: read them against the assertions. It uses your Claude account, and your own user-level skills stay loaded as competitors.

## Install

From the `jammutkarsh/skills` repository root, `./install.sh` links these six skills into `~/.agents/skills` and `~/.claude/skills` (the same idempotent symlink layout used for the other repo skills):

```bash
./install.sh              # install / update everything, including these six skills
./install.sh --dry-run    # preview commands without changing anything
```

Or link them manually:

```bash
# run these from the root of a clone of jammutkarsh/skills
ROOT="$PWD"
for s in go-perf-workflow go-memory-efficiency go-concurrency-efficiency \
         go-io-efficiency go-network-performance go-build-and-versions; do
  mkdir -p "$HOME/.agents/skills" "$HOME/.claude/skills"
  ln -sfn "$ROOT/go-optimization-guide/$s" "$HOME/.agents/skills/$s"
  ln -sfn "../../.agents/skills/$s" "$HOME/.claude/skills/$s"
done
```

The suite is also exposed as the `go-performance` plugin in this repository's `.claude-plugin/marketplace.json`:

```text
/plugin marketplace add jammutkarsh/skills
/plugin install go-performance@jammutkarsh-skills
```

Use one install path or the other: the plugin and `./install.sh` symlinks register the same six skills, so installing both duplicates them in agent skill lists. The skills modify nothing outside this repository; uninstall by removing the six symlinks (or the plugin).

## Provenance notes

- Source content: [`astavonin/go-optimization-guide`](https://github.com/astavonin/go-optimization-guide) — `docs/01-common-patterns/*.md` (15 patterns), `docs/02-networking/*.md` (13 articles), `docs/03-version-tracking/index.md`, `docs/blog/posts/*.md`. Every reference cites its source file(s).
- Numbers quoted from the guide are synthetic microbenchmark results on the author's hardware (Apple M-series / EC2 c5/c6i/c7g) at specific Go versions. They are evidence that a mechanism *can* matter, not guarantees for your service; the guide's own measurement post says exactly this.
- Where the guide's sketch code or text is outdated/racy/wrong, the skill says so explicitly under **Caveat (skill note)** instead of repeating it as fact.
- To re-sync after guide updates: diff the cited `docs/` files in the source repo and refresh the corresponding reference + evidence/numbers; re-run `memory-check.sh`/`concurrency-check.sh` when Go/tool versions move.

# Compiler and linker flags for Go

Source (upstream guide repo): `docs/01-common-patterns/comp-flags.md`.

Go exposes fewer knobs than C/Rust, but `cmd/compile` and `cmd/link` have practical flags for binary size, portability, debugging, static builds and build metadata.

## When to use which flag (from the guide's use cases)

| Goal | Flag / technique | Notes |
|---|---|---|
| Smaller release binaries / containers | `-ldflags="-s -w"` | Omits symbol table (`-s`) and DWARF (`-w`); guide says up to 30–40% smaller. Trade-off: Delve, `perf` and pprof disassembly lose symbols; keep an unstripped artifact. |
| Debug with Delve | `-gcflags="all=-N -l"` | Disables optimizations (`-N`) and inlining (`-l`) so breakpoints/stack traces are reliable. Debug-only — never benchmark or ship. |
| Cross-compile | `GOOS=... GOARCH=... go build` | e.g. `GOOS=linux GOARCH=arm64`; common values windows/darwin/linux, amd64/arm64/386/wasm. |
| Conditional code | `//go:build debug` + `-tags=debug` | Compile debug logging/features only with the tag. |
| Inject version metadata | `go build -ldflags="-X main.version=1.0.0"` | Sets a `var version = "dev"` string at link time; no source edits. |
| Fully static binary (CGO) | `CGO_ENABLED=1 GOOS=linux GOARCH=amd64 CC=gcc go build -ldflags="-linkmode=external -extldflags '-static' -s -w"` | Needs static versions (`.a`) of libraries; portable `scratch`/`distroless` binary. |
| Static + pure-Go DNS resolver | add `-tags netgo` to the static build | Avoids glibc `getaddrinfo` dependency so DNS works without libc at runtime. |
| Escape diagnostics | `go build -gcflags="-m" ./...` | See `go-memory-efficiency/references/stack-escape.md`. |
| Bounds-check / SSA debugging (skill note) | `-gcflags=-d=ssa/check_bce/debug=1` (bounds check elimination) | Go compiler debug knobs exist but are not part of the guide; treat as debugging aids, not release flags. |

## Examples

```bash
# Strip debug info for release (smaller image)
go build -ldflags="-s -w" -o app main.go

# Version injection + stripped
go build -ldflags="-s -w -X main.version=1.0.0" -o app main.go

# Debug build (Delve-friendly; don't ship/benchmark)
go build -gcflags="all=-N -l" -o app-debug main.go

# Cross compile
GOOS=linux GOARCH=arm64 go build -o app main.go

# Build tag example: //go:build debug
go build -tags=debug -o app main.go

# Fully static, CGO, pure-Go DNS
CGO_ENABLED=1 GOOS=linux GOARCH=amd64 CC=gcc \
  go build -tags netgo -ldflags="-linkmode=external -extldflags '-static' -s -w" -o app main.go
```

Static build with libcurl via CGO (guide example): `#cgo LDFLAGS: -lcurl` + the static flags above; requires `libcurl.a` available (install dev packages or build libcurl from source with `--enable-static`).

## Verify with tools

- Size: `bash <skill-dir>/scripts/binsize.sh [package]` (builds default vs `-s -w` and prints sizes/delta); or `go build -o /tmp/app . && ls -lh /tmp/app`; `du -h`.
- Symbols: `go tool nm /tmp/app | head` (symbol table present without `-s`), `file /tmp/app` ("not stripped" vs "stripped"), `go version -m /tmp/app` (module/build info).
- Linking: `ldd /tmp/app` — dynamically linked shows `libc.so.6`/loader; pure-Go static prints `not a dynamic executable` (the guide's DNS article shows this contrast for cgo vs pure-Go builds).
- Debuggability: try `dlv exec` and `go tool pprof` on a stripped build before shipping it; confirm symbolization you rely on.
- Static binary runtime: run in the target minimal container; test DNS resolution (with/without `netgo`) in that environment.

## Condition check: when NOT to use

- **Don't** add `-ldflags="-s -w"` to something you'll debug with Delve or profile with `perf` in production incidents; keep separate stripped/unstripped artifacts or an unstripped copy in a debug image (skill note).
- **Don't** ship `-gcflags="all=-N -l"`: it disables optimizations/inlining — safe for Delve only.
- **Don't** force static linking if your C libraries lack static archives (`.a`), or if you rely on glibc features (e.g. NSS/LDAP resolution); static linking + `netgo` changes DNS behavior (`go-network-performance/references/sockets-dns-tls.md`).
- **Don't** expect runtime speedup from stripping: `-s -w` affects file size/debug info only (skill note; guides list it under compiler flags but not as a performance win).
- **`-tags netgo`** is for static/minimal-DNS builds; the pure-Go resolver differs from the cgo resolver in supported DNS configurations (mDNS/LDAP/custom nsswitch) — test resolution.
- Cross-compiling with CGO requires a C toolchain for the target (`CC`/`CXX`); pure-Go cross-compiles trivially.

## Caveats / pitfalls

- **Caveat (skill note):** the guide states `-s -w` can reduce binary size up to 30–40%; actual savings depend on binary size, Go version and dependencies (runtime is most of a tiny binary). Measure with `binsize.sh` rather than promising a percentage.
- **Caveat (skill note):** Go's panics still include function/line info via pclntab even with `-s -w`, and `runtime/pprof` profiles keep names and lines (`-top` and `-list` work). Delve, `perf`/eBPF tools and pprof disassembly need the unstripped binary.
- `-extldflags` is passed to the external linker only when using external linkmode (`-linkmode=external`), typically needed with CGO.
- `-X` only sets string variables in the `main` package (or full import path) that are initialized to a constant string; build-time metadata is not a performance feature.

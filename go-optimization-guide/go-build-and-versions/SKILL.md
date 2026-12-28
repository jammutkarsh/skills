---
name: go-build-and-versions
description: "Use for Go binary-size and speed questions about the toolchain: whether build flags (-ldflags=\"-s -w\", -gcflags, static or netgo builds) shrink or speed up a binary, or how a Go version upgrade changes performance, such as encoding/json in Go 1.27."
category: performance
---

# Go build flags and version performance

## Gate

- Build flags change size, portability, debuggability and metadata, not runtime speed. `-ldflags="-s -w"` is not an optimization; `-gcflags="all=-N -l"` is for debugging only.
- Version findings are synthetic benchmarks: re-measure the user's hot paths on both toolchains before deciding anything.

## Routing

| Question | Reference |
|---|---|
| Flags, static builds, cross-compile, build tags, `-X` | `references/compiler-flags.md` |
| What changed in Go 1.24–1.27 and what to do | `references/version-performance.md` |

## Scripts

Run from the user's project root (not the skill directory); `<skill-dir>` is the directory holding this file.

```bash
bash <skill-dir>/scripts/binsize.sh ./cmd/app              # binary size: default vs -s -w
bash <skill-dir>/scripts/json-bench.sh                     # encoding/json v1 vs v2 on the local toolchain
bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -o old.txt ./pkg   # repeat on the new toolchain as new.txt
bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -c old.txt new.txt
```

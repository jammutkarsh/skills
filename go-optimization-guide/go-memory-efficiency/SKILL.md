---
name: go-memory-efficiency
description: "Use when writing or reviewing Go that concerns allocations, GC or memory footprint: sync.Pool buffer reuse, slice/map preallocation, struct field order or padding, false sharing, large values in interfaces (boxing), zero-copy or mmap, GOGC/GOMEMLIMIT, or escape analysis."
category: performance
---

# Go memory efficiency

## Gate

Apply a pattern only when `-benchmem`, an allocs/heap profile or `gctrace` points at the cost, or the waste is obvious by count (millions of structs, per-request or per-connection buffers). Then check the reference's **When to use** and **When to avoid** lists; an "avoid" match is a veto.

## Routing

| What you see | Reference |
|---|---|
| Per-request scratch buffers or objects, GC churn | `references/object-pooling.md` |
| `append` or map growth in loops with a known or estimable count | `references/memory-preallocation.md` |
| Very many structs; hot fields sharing a cache line | `references/struct-alignment.md` |
| Large values put in `any`, interfaces or interface slices on hot paths | `references/interface-boxing.md` |
| Large byte copies in I/O paths, `mmap` | `references/zero-copy.md` |
| High GC CPU, container OOM, `GOGC`/`GOMEMLIMIT`, long-lived caches | `references/gc-tuning.md` |
| Unwanted heap escapes in hot helpers | `references/stack-escape.md` |

## Scripts

Run from the user's project root (not the skill directory); `<skill-dir>` is the directory holding this file.

```bash
bash <skill-dir>/scripts/memory-check.sh all ./...         # alignment + prealloc + pool
bash <skill-dir>/scripts/memory-check.sh alignment ./...   # report only; add --fix to rewrite
bash <skill-dir>/scripts/memory-check.sh prealloc ./...
bash <skill-dir>/scripts/memory-check.sh pool ./...        # staticcheck SA6002 + vet copylocks
bash <skill-dir>/scripts/memory-check.sh escape ./...      # add --detail for -m=2
bash <skill-dir>/../go-perf-workflow/scripts/bench.sh ./pkg
bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh allocs http://localhost:6060
```

Missing tools are installed into a private cache (`GOPERF_NO_INSTALL=1` disables this). A non-zero exit usually means findings.

## Verify

Compare `allocs/op` as well as `ns/op`, run `go test -race ./...` for pooled or shared buffers, and revert if there is no measured win.

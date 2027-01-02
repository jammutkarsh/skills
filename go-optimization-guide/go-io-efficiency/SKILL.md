---
name: go-io-efficiency
description: "Use when Go code is slow on file, stream or socket I/O: many small writes or reads, syscall overhead, bufio buffering and Flush, or per-item DB inserts, RPCs or fsyncs that could be batched."
category: performance
---

# Go I/O efficiency: buffering and batching

Both trade latency and durability for fewer, larger operations.

## Gate

Use them only when per-operation cost dominates: many small `Write`/`Read` calls (check with pprof, `go tool trace` or `strace -c`), or a fixed cost per item (commit, RPC, fsync). Check the reference's **When to use** and **When to avoid** lists first: immediate delivery, durability or unbounded buffer growth rule them out.

## Routing

| Evidence | Reference |
|---|---|
| Frequent small reads or writes | `references/buffering.md` |
| Expensive call per item, some added latency acceptable | `references/batching.md` |

## Scripts

Run from the user's project root (not the skill directory); `<skill-dir>` is the directory holding this file.

```bash
bash <skill-dir>/scripts/io-bench.sh                        # self-contained demo: buffered/batched vs not, on this machine
bash <skill-dir>/../go-perf-workflow/scripts/bench.sh ./pkg # benchmark the user's code
```

## Apply and verify

`bufio.Writer` with a checked `Flush()`; batchers flush on size, on time and at shutdown, with a bounded buffer. Re-benchmark, test error and shutdown paths, and `go test -race` shared batchers.

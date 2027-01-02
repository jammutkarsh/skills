# Zero-copy techniques

Source: `docs/01-common-patterns/zero-copy.md`; benchmark: `docs/01-common-patterns/src/zero-copy_test.go`.

Zero-copy means working on existing memory instead of moving bytes buffer-to-buffer: slicing instead of copying, reusing buffers with `io.CopyBuffer`, or operating directly on `mmap`-ed pages. It reduces CPU, memory bandwidth and GC pressure in I/O-heavy, memory-bound workloads.

## When to use zero-copy (from the guide)

Highly beneficial for:

- **Network servers handling large amounts of concurrent data streams.** Avoiding unnecessary copies reduces CPU usage and latency under high load.
- **Applications with heavy I/O operations** like file streaming or real-time data processing. Data moves through the system without redundant allocations/copies.

## When to be careful / avoid (from the guide's warning)

- **Zero-copy isn't a free win.** Slices share underlying memory, so reusing them shares state. If one part of the code changes data while another still reads it, you get subtle, hard-to-track bugs. Shared memory requires discipline: clear ownership and tight control.
- **Complexity may not be worth it unless the performance gains are real and measurable.** Always benchmark before committing.
- **Compute-bound work gains little.** In the guide's SHA256 benchmark the mmap version stayed faster but the difference was small once CPU dominated: the copy was no longer the critical path.
- **`mmap` + copy is not zero-copy.** Mapping a file does not itself eliminate copying. `x/exp/mmap.ReadAt` still copies into your buffer; it only removes the per-iteration syscall/context switch. Zero-copy only occurs when the application operates directly on the mapped pages.

**Decision check:** Is the workload memory-bandwidth/copy bound (streaming, large payloads, hashing/parsing directly over pages)? Can you guarantee ownership of the underlying bytes for the view's whole lifetime? If not, use an ordinary copy.

## How

**1. `io.Reader`/`io.Writer` + reused buffer**

```go
func StreamData(src io.Reader, dst io.Writer) error {
    buf := make([]byte, 4096) // reused buffer
    _, err := io.CopyBuffer(dst, src, buf)
    return err
}
```

`io.CopyBuffer` reuses the provided buffer and avoids repeated allocations/intermediate copies. Prefer passing a pooled/reused buffer when the copy path is hot.

**2. Slicing instead of copying**

```go
func process(buffer []byte) []byte {
    return buffer[128:256] // new slice header, same backing array — no copy
}
```

Slices are zero-copy views. This means: **never mutate** a view while another party reads it; **never return a view** to a buffer that will be reused/reset (e.g. pooled scratch buffers) unless the consumer copies it first. If ownership must outlive the buffer, copy (`append([]byte(nil), b...)`) — that is the correct trade.

**3. True zero-copy with `mmap` (`unix.Mmap`)**

Use `golang.org/x/sys/unix.Mmap(fd, 0, size, PROT_READ, MAP_SHARED)` and consume the returned `[]byte` directly (hash, parse, parse-frames, writev) with no copy; then `unix.Munmap`. Avoid `golang.org/x/exp/mmap`'s `ReadAt` if you want zero-copy — it copies into your buffer and only avoids syscalls.

```go
data, err := unix.Mmap(int(f.Fd()), 0, size, unix.PROT_READ, unix.MAP_SHARED)
if err != nil { return err }
defer unix.Munmap(data)
sum := xxhash.Sum64(data) // operate directly on mapped pages
```

**4. Copy only the live bytes before handing off**

From the guide's long-lived-connections article: don't hand `buf[:n]` to another goroutine/queue if `buf` is pooled; copy the active prefix (`data := make([]byte, n); copy(data, buf[:n])`). Zero-copy is right inside the ownership window and wrong across it.

## Verify with tools

- Benchmark: `bash <skill-dir>/../go-perf-workflow/scripts/bench.sh -b 'BenchmarkCopy|BenchmarkSlice' ./...`; use `-benchmem` (0 B/op and 0 allocs/op are the tell for slicing).
- Profile: `bash <skill-dir>/../go-perf-workflow/scripts/pprof-capture.sh allocs <url>` for `runtime.memmove` / allocation sites; CPU profile shows `syscall.syscall` (pread) vs `memmove` when comparing mmap approaches.
- Benchmark setup for the mmap cases (from the guide): `go get golang.org/x/exp/mmap golang.org/x/sys/unix`, and create a 4 MB test file: `mkdir -p testdata && dd if=/dev/urandom of=./testdata/largefile.bin bs=1M count=4`.
- Run `go test -race` when views cross goroutines; race detector catches the aliasing bugs zero-copy invites.

## Evidence from the guide

| Benchmark | ns/op | B/op | allocs/op |
|---|---|---|---|
| Copy 64 KB into fresh slice | 4,246 | 65,536 | 1 |
| Re-slice 64 KB window | 0.592 | 0 | 0 |

Note the guide's own caveat: these two are not behaviourally equivalent — one deep-copies, the other creates a view; the benchmark contrasts the cost of unnecessary copying, not correctness.

mmap scenarios (4 MB window):

| Scenario | Zero-copy? | Time per op | Copies/iter | Primary effect |
|---|---|---|---|---|
| `pread` (`os.ReadAt`) copy | no | 241,354 ns | 1 | syscall on every read |
| `x/exp/mmap` + `ReadAt` | no | 181,191 ns | 1 | syscall avoidance only |
| `unix.Mmap` direct + XXHash (memory-bound) | yes | 281,249 ns vs 539,512 ns copy | 0 vs 1 (4 MB) | copy elimination (~2×) |
| `unix.Mmap` direct + SHA256 (compute-bound) | yes | 2,287,858 ns vs 2,636,956 ns | 0 vs 1 | reduced memory traffic only (~13%) |

Summary from the guide: syscall avoidance → moderate improvement; direct mapped access → large when memory-bound; direct mapped access + SHA256 → limited when compute-bound.

## Real-world users cited by the guide

fasthttp (returns slices directly, avoids string conversions), gRPC-Go (internal buffer pools), MinIO (streams disk↔network via `io.Reader`), Protobuf/MsgPack (decode into user buffers), InfluxDB/Badger (mmap storage).

## Caveats / pitfalls

- **Caveat (skill note):** mmap hazards not covered by the article: if the underlying file is truncated, accessing mapped pages can raise `SIGBUS` and crash the process; mappings count toward address space and page-fault on first touch; you must `Munmap`; on 32-bit systems large mappings are constrained. Don't mmap files being concurrently rewritten; use `ReadAt` or copy unless the access pattern and memory-bound profile justify direct pages.
- **Caveat (skill note):** conversions `string(b)` normally copy; `unsafe.String` zero-copy tricks are fragile (string immutability vs mutable buffer) — not recommended in application code.
- APIs like `fasthttp` return slices valid only until the next request; document and respect that lifetime, or copy.
- If data is mutated after slicing, use copy; verify with `-race` and tests around buffer reuse.

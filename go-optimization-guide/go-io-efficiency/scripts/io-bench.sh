#!/usr/bin/env bash
# io-bench.sh — run local demos of the guide's buffering and batching benchmarks.
#
# Usage: io-bench.sh [extra go test flags, e.g. -benchtime=1x]
#
# Creates a temporary Go module and benchmarks on this machine:
#   BenchmarkWriteUnbuffered  vs BenchmarkWriteBuffered   (10,000 small file writes)
#   BenchmarkUnbatchedIO      vs BenchmarkBatchedIO       (10,000 writes, batches of 100)
# Prints ns/op, B/op and allocs/op. Compare with the guide's numbers in references/buffering.md
# and references/batching.md; magnitudes vary by disk, OS cache and hardware.
set -euo pipefail

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

case "${1:-}" in -h|--help) usage 0 ;; esac

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cat > "$tmp/go.mod" <<'EOF'
module goperf-io-bench

go 1.24
EOF

cat > "$tmp/io_test.go" <<'EOF'
package iobench

import (
	"bufio"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

const lines = 10_000

var payload = func() []string {
	s := make([]string, lines)
	for i := range s {
		s[i] = "item-" + strconv.Itoa(i) + "\n"
	}
	return s
}()

func open(b *testing.B, path string) *os.File {
	b.Helper()
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		b.Fatal(err)
	}
	return f
}

func BenchmarkWriteUnbuffered(b *testing.B) {
	path := filepath.Join(b.TempDir(), "out.txt")
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		f := open(b, path)
		for j := 0; j < lines; j++ {
			if _, err := f.WriteString("line\n"); err != nil {
				b.Fatal(err)
			}
		}
		if err := f.Close(); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkWriteBuffered(b *testing.B) {
	path := filepath.Join(b.TempDir(), "out.txt")
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		f := open(b, path)
		w := bufio.NewWriter(f)
		for j := 0; j < lines; j++ {
			if _, err := w.WriteString("line\n"); err != nil {
				b.Fatal(err)
			}
		}
		if err := w.Flush(); err != nil {
			b.Fatal(err)
		}
		if err := f.Close(); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkUnbatchedIO(b *testing.B) {
	path := filepath.Join(b.TempDir(), "out.txt")
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		f := open(b, path)
		for j := 0; j < lines; j++ {
			if _, err := f.WriteString(payload[j]); err != nil {
				b.Fatal(err)
			}
		}
		if err := f.Close(); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkBatchedIO(b *testing.B) {
	path := filepath.Join(b.TempDir(), "out.txt")
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		f := open(b, path)
		var sb strings.Builder
		for j := 0; j < lines; j++ {
			sb.WriteString(payload[j])
			if (j+1)%100 == 0 {
				if _, err := f.WriteString(sb.String()); err != nil {
					b.Fatal(err)
				}
				sb.Reset()
			}
		}
		if sb.Len() > 0 {
			if _, err := f.WriteString(sb.String()); err != nil {
				b.Fatal(err)
			}
		}
		if err := f.Close(); err != nil {
			b.Fatal(err)
		}
	}
}
EOF

cd "$tmp"
echo "Running guide-style buffering/batching benchmarks (10,000 items per op)..." >&2
go test -run '^$' -bench . -benchmem -count=1 "$@"

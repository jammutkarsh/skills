#!/usr/bin/env bash
# pprof-capture.sh — capture a profile from a net/http/pprof endpoint and show the top.
#
# Usage: pprof-capture.sh <cpu|heap|allocs|goroutine|block|mutex|trace> <base-url> [seconds] [outdir]
#
# Examples:
#   bash <skill-dir>/scripts/pprof-capture.sh cpu   http://localhost:6060 30
#   bash <skill-dir>/scripts/pprof-capture.sh heap  http://localhost:6060
#   bash <skill-dir>/scripts/pprof-capture.sh allocs http://localhost:6060
#   bash <skill-dir>/scripts/pprof-capture.sh goroutine http://localhost:6060
#   bash <skill-dir>/scripts/pprof-capture.sh trace http://localhost:6060 10
#
# The service must expose net/http/pprof (import _ "net/http/pprof" plus an HTTP server).
# Profiles are saved under OUTDIR (default: $TMPDIR/goperf-pprof-<epoch>) for reuse.
set -euo pipefail

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

case "${1:-}" in -h|--help) usage 0 ;; esac

kind="${1:-}"
base="${2:-}"
seconds="${3:-30}"
if [ -z "$kind" ] || [ -z "$base" ]; then usage 1; fi
base="${base%/}"
outdir="${4:-${TMPDIR:-/tmp}/goperf-pprof-$(date +%s)}"
mkdir -p "$outdir"

if ! command -v curl >/dev/null 2>&1; then echo "curl is required" >&2; exit 1; fi
if ! command -v go >/dev/null 2>&1; then echo "go toolchain is required (go tool pprof)" >&2; exit 1; fi

fetch() { # url outfile
  curl -fsS --max-time "$(( seconds + 30 ))" "$1" -o "$2"
}

pprof_top() { # file extra-flags...
  local file="$1"; shift
  go tool pprof -top -nodecount=25 "$@" "$file"
}

case "$kind" in
  cpu)
    f="$outdir/cpu.pb.gz"
    echo "capturing ${seconds}s CPU profile from $base ..." >&2
    fetch "$base/debug/pprof/profile?seconds=$seconds" "$f"
    pprof_top "$f"
    echo; echo "Interactive: go tool pprof -http=:7070 '$f'" >&2
    ;;
  heap)
    f="$outdir/heap.pb.gz"
    echo "capturing heap profile (inuse_space = retained) ..." >&2
    fetch "$base/debug/pprof/heap" "$f"
    pprof_top "$f" -inuse_space
    echo; echo "Allocation rate (alloc_space): go tool pprof -top -alloc_space '$f'" >&2
    ;;
  allocs)
    f="$outdir/allocs.pb.gz"
    echo "capturing allocs profile (alloc_space = allocation rate) ..." >&2
    fetch "$base/debug/pprof/allocs" "$f"
    pprof_top "$f" -alloc_space
    echo; echo "Retained (inuse_space): go tool pprof -top -inuse_space '$f'" >&2
    ;;
  goroutine)
    f="$outdir/goroutines.txt"
    fetch "$base/debug/pprof/goroutine?debug=2" "$f"
    echo "goroutine dump saved: $f ($(grep -c '^goroutine ' "$f" || true) goroutines)" >&2
    head -n 60 "$f"
    ;;
  block)
    f="$outdir/block.pb.gz"
    echo "capturing block profile (needs runtime.SetBlockProfileRate > 0) ..." >&2
    fetch "$base/debug/pprof/block" "$f"
    pprof_top "$f"
    ;;
  mutex)
    f="$outdir/mutex.pb.gz"
    echo "capturing mutex profile (needs runtime.SetMutexProfileFraction > 0) ..." >&2
    fetch "$base/debug/pprof/mutex" "$f"
    pprof_top "$f"
    ;;
  trace)
    f="$outdir/trace.out"
    echo "capturing ${seconds}s execution trace from $base ..." >&2
    fetch "$base/debug/pprof/trace?seconds=$seconds" "$f"
    echo "trace saved: $f"
    echo "Open it with: go tool trace '$f'"
    ;;
  *)
    echo "unknown profile kind: $kind" >&2
    usage 1
    ;;
esac

#!/usr/bin/env bash
# bench.sh — run Go microbenchmarks with allocations, repeats and benchstat.
#
# Usage:
#   bench.sh [-b REGEX] [-n COUNT] [-o FILE] [-p CPU-LIST] <package> [bench regex]
#   bench.sh -c <old.txt> <new.txt>       # compare two saved raw runs with benchstat
#
# Examples:
#   bash <skill-dir>/scripts/bench.sh ./pkg                              # all benchmarks, 10 runs
#   bash <skill-dir>/scripts/bench.sh -b 'BenchmarkAppend' -n 20 ./pkg
#   bash <skill-dir>/scripts/bench.sh -o /tmp/old.txt ./pkg
#   bash <skill-dir>/scripts/bench.sh -p 1,8 ./pkg                       # run with -cpu=1,8
#   bash <skill-dir>/scripts/bench.sh -c /tmp/old.txt /tmp/new.txt
#
# benchstat is installed on demand into ${GOPERF_TOOLS_DIR:-$XDG_CACHE_HOME/goperf-tools/<go version>/bin}.
# Set GOPERF_NO_INSTALL=1 to forbid auto-install.
set -euo pipefail

# One cache per Go version: tools built for an older Go can fail on newer export data.
GO_VERSION="$(go env GOVERSION 2>/dev/null | tr ' /' '__' || true)"
TOOLS_DIR="${GOPERF_TOOLS_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/goperf-tools/${GO_VERSION:-unknown}/bin}"

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

find_tool() {
  local name="$1" p
  for p in "$TOOLS_DIR/$name" \
           "$(command -v "$name" 2>/dev/null || true)" \
           "$(go env GOPATH 2>/dev/null || true)/bin/$name" \
           "$HOME/.local/bin/$name" \
           "$HOME/go/bin/$name"; do
    if [ -n "$p" ] && [ -x "$p" ]; then printf '%s\n' "$p"; return 0; fi
  done
  return 1
}

ensure_benchstat() {
  local p
  if [ -x "$TOOLS_DIR/benchstat" ]; then printf '%s\n' "$TOOLS_DIR/benchstat"; return 0; fi
  if [ "${GOPERF_NO_INSTALL:-0}" = "1" ]; then
    if p="$(find_tool benchstat)"; then printf '%s\n' "$p"; return 0; fi
    echo "benchstat not found. Install: go install golang.org/x/perf/cmd/benchstat@latest" >&2
    return 1
  fi
  echo "installing benchstat into $TOOLS_DIR ..." >&2
  mkdir -p "$TOOLS_DIR"
  if GOBIN="$TOOLS_DIR" go install golang.org/x/perf/cmd/benchstat@latest >&2; then
    printf '%s\n' "$TOOLS_DIR/benchstat"
    return 0
  fi
  if p="$(find_tool benchstat)"; then printf '%s\n' "$p"; return 0; fi
  return 1
}

mode="run"
regex="."
count="10" # benchstat needs at least 6 samples for a confidence interval
out=""
cpulist=""

while getopts ":b:n:o:c:p:h" opt; do
  case "$opt" in
    b) regex="$OPTARG" ;;
    n) count="$OPTARG" ;;
    o) out="$OPTARG" ;;
    c) mode="compare"; old="$OPTARG" ;;
    p) cpulist="$OPTARG" ;;
    h) usage 0 ;;
    \?) echo "unknown option: -$OPTARG" >&2; usage 1 ;;
    :) echo "option -$OPTARG needs an argument" >&2; usage 1 ;;
  esac
done
shift $((OPTIND - 1))

if [ "$mode" = "compare" ]; then
  new="${1:-}"
  if [ -z "$new" ] || [ ! -f "$old" ] || [ ! -f "$new" ]; then
    echo "usage: bench.sh -c OLD.txt NEW.txt (both files must exist)" >&2
    exit 1
  fi
  benchstat_bin="$(ensure_benchstat)"
  exec "$benchstat_bin" "$old" "$new"
fi

pkg="${1:-./...}"
if [ -n "${2:-}" ] && [ "$regex" = "." ]; then regex="$2"; fi

if [ -z "$out" ]; then
  out="${TMPDIR:-/tmp}/goperf-bench-$(date +%s).txt"
fi
mkdir -p "$(dirname "$out")"

cmd=(go test -run '^$' -bench "$regex" -benchmem -count "$count")
if [ -n "$cpulist" ]; then cmd+=(-cpu "$cpulist"); fi
cmd+=("$pkg")

echo "+ ${cmd[*]}" >&2
if ! "${cmd[@]}" | tee "$out"; then
  echo "go test failed (see output above)" >&2
  exit 1
fi

if ! grep -q '^Benchmark' "$out"; then
  echo "No benchmark lines matched -bench '$regex' in $pkg. Check the benchmark name/package." >&2
  exit 1
fi

echo
echo "raw run saved: $out" >&2
if benchstat_bin="$(ensure_benchstat)"; then
  echo "--- benchstat (${count} samples) ---"
  "$benchstat_bin" "$out" || true
else
  echo "benchstat unavailable; the raw results above are complete." >&2
fi
echo
echo "Compare after a change:  $0 -c \"$out\" <new-run.txt>" >&2

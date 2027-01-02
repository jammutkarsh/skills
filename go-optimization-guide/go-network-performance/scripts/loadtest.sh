#!/usr/bin/env bash
# loadtest.sh — run a quick HTTP load test with whichever guide tool is installed.
#
# Usage: loadtest.sh <url> [--rate N] [--duration 30s] [--tool vegeta|wrk|k6]
#   --rate N        requests/sec target for vegeta (default 100) / VU estimate for k6;
#                   wrk has no rate limit and ignores it
#   --duration D    load duration (default 30s); also sets k6 hold stage
#   --tool T        force vegeta | wrk | k6 (default: first available, in that order)
#
# Tool roles (guide: docs/02-networking/bench-and-load.md):
#   vegeta — constant request rate, percentiles/histogram (best for before/after comparisons)
#   wrk    — upper-bound throughput stress
#   k6     — scenario/staged load
#
# Install hints:
#   go install github.com/tsenart/vegeta/v12@latest
#   brew install wrk        # or your package manager / build from source
#   brew install k6
set -euo pipefail

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

url=""
rate="100"
rate_set=0
duration="30s"
want_tool=""
while [ $# -gt 0 ]; do
  case "$1" in
    --rate) rate="${2:-}"; rate_set=1; shift 2 ;;
    --duration) duration="${2:-}"; shift 2 ;;
    --tool) want_tool="${2:-}"; shift 2 ;;
    -h|--help) usage 0 ;;
    -*) echo "unknown option: $1" >&2; usage 1 ;;
    *) if [ -z "$url" ]; then url="$1"; else echo "unexpected argument: $1" >&2; usage 1; fi; shift ;;
  esac
done
[ -z "$url" ] && usage 1

have() { command -v "$1" >/dev/null 2>&1; }

tool="$want_tool"
if [ -z "$tool" ]; then
  if have vegeta; then tool=vegeta
  elif have wrk; then tool=wrk
  elif have k6; then tool=k6
  else
    echo "No load-testing tool found (vegeta, wrk, k6)." >&2
    echo "Install one of:" >&2
    echo "  go install github.com/tsenart/vegeta/v12@latest" >&2
    echo "  brew install wrk" >&2
    echo "  brew install k6" >&2
    exit 2
  fi
fi

workdir="${TMPDIR:-/tmp}/goperf-load-$(date +%s)"
mkdir -p "$workdir"

case "$tool" in
  vegeta)
    if ! have vegeta; then
      echo "vegeta not found. Install: go install github.com/tsenart/vegeta/v12@latest" >&2
      exit 2
    fi
    printf 'GET %s\n' "$url" > "$workdir/targets.txt"
    echo "+ vegeta attack -rate=$rate -duration=$duration $url" >&2
    vegeta attack -rate="$rate" -duration="$duration" -targets="$workdir/targets.txt" \
      | tee "$workdir/results.bin" \
      | vegeta report
    echo
    echo "Percentiles / histogram:"
    vegeta report -type="hist[0,10ms,50ms,100ms,200ms,500ms,1s,2s]" < "$workdir/results.bin" || true
    echo
    echo "Raw results: $workdir/results.bin" >&2
    echo "Reprint later: vegeta report < '$workdir/results.bin'   |   plot: vegeta plot < '$workdir/results.bin' > plot.html" >&2
    ;;
  wrk)
    if ! have wrk; then
      echo "wrk not found. Install: brew install wrk (or build from source)" >&2
      exit 2
    fi
    if [ "$rate_set" = "1" ]; then
      echo "warning: wrk ignores --rate and runs at maximum throughput; install vegeta for a fixed rate" >&2
    fi
    echo "+ wrk -t4 -c100 --latency -d$duration $url" >&2
    wrk -t4 -c100 --latency -d"$duration" "$url" | tee "$workdir/wrk.txt"
    ;;
  k6)
    if ! have k6; then
      echo "k6 not found. Install: brew install k6" >&2
      exit 2
    fi
    cat > "$workdir/script.js" <<EOF
import http from 'k6/http';
import { sleep } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: ${rate} },
    { duration: '${duration}', target: ${rate} },
    { duration: '10s', target: 0 },
  ],
};

export default function () {
  http.get('${url}');
  sleep(1);
}
EOF
    echo "+ k6 run $workdir/script.js" >&2
    k6 run "$workdir/script.js"
    ;;
  *)
    echo "unknown tool: $tool (expected vegeta, wrk or k6)" >&2
    exit 1
    ;;
esac

#!/usr/bin/env bash
# sched-trace.sh — run a program with the Go scheduler trace enabled.
#
# Usage: sched-trace.sh <command> [args...]
# Env:   SCHEDTRACE  override the GODEBUG scheduler value (default: schedtrace=1000,scheddetail=1)
#
# Example: bash <skill-dir>/scripts/sched-trace.sh ./my-server
# Read the SCHED lines: gomaxprocs, idleprocs, threads, spinningthreads, needspinning,
# idlethreads, runqueue, gcwaiting, and per-P (schedtick, syscalltick, runqsize, timerslen).
set -euo pipefail
if [ $# -lt 1 ]; then
  awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"
  exit 1
fi
value="${SCHEDTRACE:-schedtrace=1000,scheddetail=1}"
if [ -z "${GODEBUG:-}" ]; then
  export GODEBUG="$value"
elif [[ ",${GODEBUG}," == *",${value},"* ]]; then
  : # already present; keep any other GODEBUG settings intact
else
  export GODEBUG="${GODEBUG},${value}"
fi
exec "$@"

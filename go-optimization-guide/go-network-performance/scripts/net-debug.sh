#!/usr/bin/env bash
# net-debug.sh — run a program with Go networking GODEBUG diagnostics enabled.
#
# Usage: net-debug.sh <command> [args...]
# Env:   NETDEBUG  override the GODEBUG value (default: netdns=2,netpoll=1)
#
# Examples:
#   scripts/net-debug.sh ./my-server
#   NETDEBUG=netdns=go,netpoll=1 scripts/net-debug.sh go run .
#
# What to look for:
#   netdns=2  — DNS query handling, timings, retries, cgo/Go resolver fallbacks
#   netpoll=1 — netpoller events (poll returned n=..., waking g=... for fd=...)
set -euo pipefail
if [ $# -lt 1 ]; then
  awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"
  exit 1
fi
value="${NETDEBUG:-netdns=2,netpoll=1}"
if [ -z "${GODEBUG:-}" ]; then
  export GODEBUG="$value"
elif [[ ",${GODEBUG}," == *",${value},"* ]]; then
  : # already present; keep any other GODEBUG settings intact
else
  export GODEBUG="${GODEBUG},${value}"
fi
exec "$@"

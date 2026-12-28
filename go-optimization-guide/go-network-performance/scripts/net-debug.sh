#!/usr/bin/env bash
# net-debug.sh — run a program with Go DNS-resolver GODEBUG diagnostics enabled.
#
# Usage: net-debug.sh <command> [args...]
# Env:   NETDEBUG  override the GODEBUG value (default: netdns=2)
#
# Examples:
#   bash <skill-dir>/scripts/net-debug.sh ./my-server
#   NETDEBUG=netdns=go+2 bash <skill-dir>/scripts/net-debug.sh go run .
#
# What to look for:
#   netdns=2 — which resolver (pure Go or cgo) each lookup uses and why
set -euo pipefail
if [ $# -lt 1 ]; then
  awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"
  exit 1
fi
value="${NETDEBUG:-netdns=2}"
if [ -z "${GODEBUG:-}" ]; then
  export GODEBUG="$value"
elif [[ ",${GODEBUG}," == *",${value},"* ]]; then
  : # already present; keep any other GODEBUG settings intact
else
  export GODEBUG="${GODEBUG},${value}"
fi
exec "$@"

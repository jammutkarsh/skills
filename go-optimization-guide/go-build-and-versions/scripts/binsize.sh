#!/usr/bin/env bash
# binsize.sh — compare binary size with default build flags vs -ldflags="-s -w".
#
# Usage: binsize.sh [main-package]     (default: .)
#
# Builds the package twice into a temp dir and reports sizes. -s -w omits the
# symbol table and DWARF debug info; it is a size/distribution trade-off, not a
# runtime speed-up, and it removes the symbols Delve, perf and pprof
# disassembly need — keep an unstripped artifact for debugging.
set -euo pipefail

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

pkg="."
case "${1:-}" in
  -h|--help) usage 0 ;;
  "") ;;
  *) pkg="$1" ;;
esac

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "go version: $(go version)" >&2
echo "building $pkg ..." >&2
if ! go build -o "$tmp/app-default" "$pkg" 2>"$tmp/err1"; then
  cat "$tmp/err1" >&2
  echo "default build failed (is $pkg a main package?)" >&2
  exit 1
fi
if ! go build -ldflags="-s -w" -o "$tmp/app-stripped" "$pkg" 2>"$tmp/err2"; then
  cat "$tmp/err2" >&2
  echo "stripped build failed" >&2
  exit 1
fi

size_default=$(wc -c < "$tmp/app-default" | tr -d ' ')
size_stripped=$(wc -c < "$tmp/app-stripped" | tr -d ' ')

human() { awk -v b="$1" 'BEGIN { if (b >= 1048576) printf "%.2f MiB", b/1048576; else if (b >= 1024) printf "%.1f KiB", b/1024; else printf "%d B", b }'; }

awk -v d="$size_default" -v s="$size_stripped" 'BEGIN {
  printf "default        : %10d bytes (%.2f MiB)\n", d, d/1048576
  printf "-ldflags=\"-s -w\": %10d bytes (%.2f MiB)\n", s, s/1048576
  if (d > 0) printf "saved          : %10d bytes (%.1f%%)\n", d-s, (d-s)*100/d
}'
echo
echo "note: stripped build has no symbol table/DWARF — keep the unstripped binary for Delve, perf and pprof disassembly." >&2

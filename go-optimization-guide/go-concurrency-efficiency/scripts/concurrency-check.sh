#!/usr/bin/env bash
# concurrency-check.sh — static + race checks for the concurrency patterns.
#
# Usage:
#   concurrency-check.sh static [packages...]   # go vet + staticcheck checks below
#   concurrency-check.sh race   [packages...]   # go test -race -count=1
#   concurrency-check.sh all    [packages...]   # static then race
#
# Checks:
#   go vet       : atomic, copylocks, lostcancel
#   staticcheck  : SA6002 (sync.Pool non-pointer), SA1029 (built-in context key),
#                  SA1012 (nil context), SA2000 (WaitGroup.Add in goroutine),
#                  SA2003 (deferred Lock right after Lock)
#
# Default package pattern: ./...
# Missing staticcheck is installed into ${GOPERF_TOOLS_DIR:-$XDG_CACHE_HOME/goperf-tools/<go version>/bin}.
# Set GOPERF_NO_INSTALL=1 to forbid installation.
set -uo pipefail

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

ensure_staticcheck() {
  local p
  if [ -x "$TOOLS_DIR/staticcheck" ]; then printf '%s\n' "$TOOLS_DIR/staticcheck"; return 0; fi
  if [ "${GOPERF_NO_INSTALL:-0}" = "1" ]; then
    if p="$(find_tool staticcheck)"; then printf '%s\n' "$p"; return 0; fi
    echo "missing staticcheck. Install with: go install honnef.co/go/tools/cmd/staticcheck@latest" >&2
    return 1
  fi
  echo "installing staticcheck into $TOOLS_DIR ..." >&2
  mkdir -p "$TOOLS_DIR"
  if GOBIN="$TOOLS_DIR" go install honnef.co/go/tools/cmd/staticcheck@latest >&2; then
    printf '%s\n' "$TOOLS_DIR/staticcheck"
    return 0
  fi
  if p="$(find_tool staticcheck)"; then
    echo "warning: install failed; falling back to $p (may be stale for this Go version)" >&2
    printf '%s\n' "$p"
    return 0
  fi
  return 1
}

run_static() {
  local pkgs=("$@"); [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  local rc=0 bin
  echo "== go vet (atomic, copylocks, lostcancel) ==" >&2
  go vet -atomic -copylocks -lostcancel "${pkgs[@]}" || rc=1
  echo "== staticcheck (SA6002, SA1029, SA1012, SA2000, SA2003) ==" >&2
  if bin="$(ensure_staticcheck)"; then
    "$bin" -checks 'SA6002,SA1029,SA1012,SA2000,SA2003' "${pkgs[@]}" || rc=1
  else
    rc=1
  fi
  return "$rc"
}

run_race() {
  local pkgs=("$@"); [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  echo "== go test -race -count=1 (${pkgs[*]}) ==" >&2
  go test -race -count=1 "${pkgs[@]}"
}

[ $# -lt 1 ] && usage 1
cmd="$1"; shift
case "$cmd" in
  static) run_static "$@" ;;
  race)   run_race "$@" ;;
  all)
    rc=0
    run_static "$@" || rc=1
    run_race "$@" || rc=1
    exit "$rc"
    ;;
  -h|--help|help) usage 0 ;;
  *) echo "unknown command: $cmd" >&2; usage 1 ;;
esac

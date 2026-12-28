#!/usr/bin/env bash
# memory-check.sh — run the static tools tied to the memory-efficiency guide articles.
#
# Usage:
#   memory-check.sh all      [packages...]   # alignment + prealloc + sync.Pool checks
#   memory-check.sh alignment [--fix] [packages...]
#   memory-check.sh prealloc [packages...]
#   memory-check.sh pool     [packages...]   # staticcheck SA6002 + go vet copylocks
#   memory-check.sh escape   [--detail] [packages...]  # go build -gcflags=-m (-m=2 with --detail)
#
# Default package pattern: ./...
# Tools used: fieldalignment / betteralign, prealloc (-forloops), staticcheck, go vet, go build.
# Missing tools are installed into ${GOPERF_TOOLS_DIR:-$XDG_CACHE_HOME/goperf-tools/<go version>/bin}.
# Set GOPERF_NO_INSTALL=1 to forbid installation (the script then prints the install command).
set -uo pipefail

# One cache per Go version: tools built for an older Go can fail on newer export data.
GO_VERSION="$(go env GOVERSION 2>/dev/null | tr ' /' '__' || true)"
TOOLS_DIR="${GOPERF_TOOLS_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/goperf-tools/${GO_VERSION:-unknown}/bin}"

usage() { awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit "${1:-0}"; }

find_tool() {
  local name="$1" p
  # Prefer our own up-to-date tools cache first; system/go-bin copies can be
  # older than the installed Go toolchain (e.g. staticcheck export-data errors).
  for p in "$TOOLS_DIR/$name" \
           "$(command -v "$name" 2>/dev/null || true)" \
           "$(go env GOPATH 2>/dev/null || true)/bin/$name" \
           "$HOME/.local/bin/$name" \
           "$HOME/go/bin/$name"; do
    if [ -n "$p" ] && [ -x "$p" ]; then printf '%s\n' "$p"; return 0; fi
  done
  return 1
}

ensure_go_tool() { # name pkg
  local name="$1" pkg="$2" p
  if [ -x "$TOOLS_DIR/$name" ]; then printf '%s\n' "$TOOLS_DIR/$name"; return 0; fi
  if [ "${GOPERF_NO_INSTALL:-0}" = "1" ]; then
    if p="$(find_tool "$name")"; then printf '%s\n' "$p"; return 0; fi
    echo "missing $name. Install with: go install ${pkg}@latest" >&2
    return 1
  fi
  echo "installing $name into $TOOLS_DIR ..." >&2
  mkdir -p "$TOOLS_DIR"
  if GOBIN="$TOOLS_DIR" go install "${pkg}@latest" >&2; then
    printf '%s\n' "$TOOLS_DIR/$name"
    return 0
  fi
  # Install failed (e.g. offline): fall back to an existing copy if one works.
  if p="$(find_tool "$name")"; then
    echo "warning: installing $name failed; falling back to $p (may be stale for this Go version)" >&2
    printf '%s\n' "$p"
    return 0
  fi
  return 1
}

ensure_prealloc() {
  local p
  if [ -x "$TOOLS_DIR/prealloc" ]; then printf '%s\n' "$TOOLS_DIR/prealloc"; return 0; fi
  if [ "${GOPERF_NO_INSTALL:-0}" = "1" ]; then
    if p="$(find_tool prealloc)"; then printf '%s\n' "$p"; return 0; fi
    echo "missing prealloc. Install with: go install github.com/alexkohler/prealloc@latest" >&2
    return 1
  fi
  # prealloc v1.1.0 built with older x/tools breaks on Go >= 1.27 ("package ... without types").
  # Rebuild it from the module cache with the current x/tools.
  echo "installing prealloc (rebuilt with current x/tools) into $TOOLS_DIR ..." >&2
  mkdir -p "$TOOLS_DIR"
  local ver src tmp
  ver="$(go list -m -f '{{.Version}}' github.com/alexkohler/prealloc@latest 2>/dev/null || echo v1.1.0)"
  go mod download "github.com/alexkohler/prealloc@${ver}" >/dev/null 2>&1 || true
  src="$(go env GOMODCACHE)/github.com/alexkohler/prealloc@${ver}"
  if [ ! -d "$src" ]; then echo "cannot locate prealloc source in module cache ($src)" >&2; return 1; fi
  tmp="$(mktemp -d)"
  cp -R "$src/." "$tmp/"
  chmod -R u+w "$tmp"
  if ! (cd "$tmp" && go get golang.org/x/tools@latest >/dev/null 2>&1 && GOBIN="$TOOLS_DIR" go install .) >&2; then
    rm -rf "$tmp"
    echo "failed to build prealloc; try: go install github.com/alexkohler/prealloc@latest" >&2
    return 1
  fi
  rm -rf "$tmp"
  printf '%s\n' "$TOOLS_DIR/prealloc"
}

run_alignment() {
  local fix=0 pkgs=()
  for a in "$@"; do if [ "$a" = "--fix" ] || [ "$a" = "-fix" ]; then fix=1; else pkgs+=("$a"); fi; done
  [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  echo "== struct alignment (${pkgs[*]}) ==" >&2
  if [ "$fix" = "1" ]; then
    local bin rc=0
    if bin="$(ensure_go_tool betteralign github.com/dkorunic/betteralign/cmd/betteralign)"; then
      "$bin" -apply "${pkgs[@]}" || rc=$?
    elif bin="$(ensure_go_tool fieldalignment golang.org/x/tools/go/analysis/passes/fieldalignment/cmd/fieldalignment)"; then
      "$bin" -fix "${pkgs[@]}" || rc=$?
    else
      return 1
    fi
    # Analysis drivers exit 3 when they report diagnostics, fixed or not.
    if [ "$rc" != "0" ] && [ "$rc" != "3" ]; then return "$rc"; fi
    # Some structs are reported but left alone (positional literals, one-line
    # declarations), so check again instead of trusting the exit status.
    echo "== structs still misaligned after the rewrite ==" >&2
    rc=0
    "$bin" "${pkgs[@]}" || rc=$?
    if [ "$rc" = "0" ]; then
      echo "none. Now run: go build ./... && go test ./..." >&2
    else
      echo "the structs above were NOT rewritten; reorder them by hand or leave them. Then run: go build ./... && go test ./..." >&2
    fi
    return "$rc"
  fi
  local bin
  if bin="$(ensure_go_tool fieldalignment golang.org/x/tools/go/analysis/passes/fieldalignment/cmd/fieldalignment)"; then
    "$bin" "${pkgs[@]}"; return $?
  elif bin="$(ensure_go_tool betteralign github.com/dkorunic/betteralign/cmd/betteralign)"; then
    "$bin" "${pkgs[@]}"; return $?
  fi
  return 1
}

run_prealloc() {
  local pkgs=("$@"); [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  echo "== preallocation (prealloc -forloops ${pkgs[*]}) ==" >&2
  local bin
  bin="$(ensure_prealloc)" || return 1
  "$bin" -forloops "${pkgs[@]}"; return $?
}

run_pool() {
  local pkgs=("$@"); [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  echo "== sync.Pool misuse (staticcheck SA6002) ==" >&2
  local rc=0 bin
  if bin="$(ensure_go_tool staticcheck honnef.co/go/tools/cmd/staticcheck)"; then
    "$bin" -checks 'SA6002' "${pkgs[@]}" || rc=$?
  else
    rc=1
  fi
  echo "== lock copies (go vet -copylocks) ==" >&2
  go vet -copylocks "${pkgs[@]}" || rc=1
  return "$rc"
}

run_escape() {
  local detail=0 pkgs=()
  for a in "$@"; do if [ "$a" = "--detail" ] || [ "$a" = "-detail" ]; then detail=1; else pkgs+=("$a"); fi; done
  [ ${#pkgs[@]} -eq 0 ] && pkgs=("./...")
  local flag="-m"; [ "$detail" = "1" ] && flag="-m=2"
  echo "== escape analysis (go build -gcflags='$flag' ${pkgs[*]}) ==" >&2
  local out; out="$(mktemp)"
  # -o /dev/null: a lone main package would otherwise drop its binary in the repo.
  if ! go build -o /dev/null -gcflags="$flag" "${pkgs[@]}" 2>"$out"; then
    echo "go build failed:" >&2; cat "$out"; rm -f "$out"; return 1
  fi
  local lines
  lines="$(grep -E 'escapes to heap|moved to heap|leaking param|does not escape' "$out" || true)"
  rm -f "$out"
  if [ -z "$lines" ]; then
    echo "No escape diagnostics matched (nothing moved to heap / escaping in these packages)."
    return 0
  fi
  printf '%s\n' "$lines"
  echo
  echo "$(printf '%s\n' "$lines" | wc -l | tr -d ' ') diagnostics. Read 'moved to heap' / 'escapes to heap' as heap placement hints; check before changing idiomatic constructor returns." >&2
}

[ $# -lt 1 ] && usage 1
cmd="$1"; shift
case "$cmd" in
  all)
    rc=0
    run_alignment "$@" || rc=1
    run_prealloc "$@" || rc=1
    run_pool "$@" || rc=1
    exit "$rc"
    ;;
  alignment|align) run_alignment "$@" ;;
  prealloc)         run_prealloc "$@" ;;
  pool|syncpool)    run_pool "$@" ;;
  escape|escapes)   run_escape "$@" ;;
  -h|--help|help)   usage 0 ;;
  *) echo "unknown command: $cmd" >&2; usage 1 ;;
esac

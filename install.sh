#!/usr/bin/env bash
# Re-install all public skills tracked by this repo's dashboard.
# Local generated skills and Claude-synced built-ins are not recreated here.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DRY_RUN=0

usage() {
  cat <<'EOF'
Re-install all public skills tracked by the skills dashboard.

Usage:
  ./install.sh            Install / update everything
  ./install.sh --dry-run  Print what would run without changing anything
  ./install.sh --help     Show this help

Installs skill packages with the skills CLI for both Claude Code and OpenCode,
Claude Code plugins (Superpowers, Figma, Postman, Cloudflare, EGM, Slack,
Ponytail, Vibe Wise, AutoHarness), cloned OpenCode skill collections, and
the LinkedIn skills bundle. Finally rebuilds dashboard/index.html when Node is
available.
EOF
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then usage; exit 0; fi
if [[ "${1:-}" == "--dry-run" ]]; then DRY_RUN=1; fi
if [[ $# -gt 1 ]]; then usage >&2; exit 1; fi

run() {
  if [[ $DRY_RUN -eq 1 ]]; then
    printf '[dry-run]'
    printf ' %q' "$@"
    printf '\n'
  else
    "$@"
  fi
}

say() { printf '\n== %s ==\n' "$1"; }

add_skill() {
  run npx --yes skills add "$@" -g -a claude-code -a opencode -y --no-telemetry
}

install_plugin() {
  local plugin="$1" marketplace="$2"
  run claude plugin install "$plugin" --marketplace "$marketplace" -s user -y
}

ensure_git() {
  local url="$1" dest="$2"
  if [[ -d "$dest/.git" ]]; then
    run git -C "$dest" pull --ff-only
  else
    run mkdir -p "$(dirname "$dest")"
    run git clone --depth 1 "$url" "$dest"
  fi
}

link_path() {
  local src="$1" dest="$2"
  if [[ -e "$dest" && ! -L "$dest" ]]; then
    printf 'skip existing %s (not a symlink)\n' "$dest"
    return
  fi
  run ln -sfn "$src" "$dest"
}

link_skill_dir() {
  local name="$1" src="$2"
  run mkdir -p "$HOME/.agents/skills" "$HOME/.claude/skills"
  link_path "$src" "$HOME/.agents/skills/$name"
  link_path "../../.agents/skills/$name" "$HOME/.claude/skills/$name"
}

clone_sparse_skill() {
  local name="$1" url="$2" remote_path="$3"
  local cache="$HOME/.local/share/skills-sources/$name"
  if [[ -d "$cache/.git" ]]; then
    run git -C "$cache" sparse-checkout set "$remote_path"
    run git -C "$cache" pull --ff-only
  else
    run mkdir -p "$HOME/.local/share/skills-sources"
    run git clone --depth 1 --filter=blob:none --sparse "$url" "$cache"
    run git -C "$cache" sparse-checkout set "$remote_path"
  fi
  link_skill_dir "$name" "$cache/$remote_path"
}

say "Skill packages (skills CLI → Claude Code + OpenCode)"
add_skill thesysdev/skills --skill openui
add_skill Jakubantalik/transitions.dev --skill '*'
add_skill alibaba/open-code-review --skill open-code-review --rename china-code-review
add_skill alibaba/open-code-review --skill open-code-review-delegate --rename china-code-review-delegate
add_skill Leonxlnx/cinetic --skill '*'
add_skill ai-job-search-dev/ai-job-search --skill '*'
add_skill specular-org/Specular --skill '*'
add_skill kajisho5/ffmpeg-skill --skill '*'
add_skill microsoft/tui-test --skill '*'
add_skill mattpocock/skills --skill '*'
add_skill cloudflare/skills --skill '*'
add_skill vercel-labs/skills --skill find-skills
add_skill bholmesdev/skills --skill free-disk-space
add_skill yetone/kill-ai-slop --skill kill-ai-slop

say "Claude Code plugin libraries"
install_plugin superpowers anthropics/claude-plugins-official
install_plugin figma anthropics/claude-plugins-official
install_plugin postman anthropics/claude-plugins-official
install_plugin cloudflare cloudflare/skills
install_plugin ponytail dietrichgebert/ponytail
install_plugin vibe-wise nykooi1/vibe-wise
install_plugin autoharness tigerless-labs/autoharness
install_plugin egm google/elephant-goldfish-model
install_plugin slack slackapi/slack-skills-plugin

say "OpenCode skill collections"
ensure_git https://github.com/AustinZ21/cinematic-skills.git "$HOME/.config/opencode/skills/cinematic-skills"
ensure_git https://github.com/bradautomates/claude-video.git "$HOME/.config/opencode/skills/claude-video"
ensure_git https://github.com/JuneYaooo/rea-video.git "$HOME/.config/opencode/skills/rea-video"
ensure_git https://github.com/CloudAI-X/threejs-skills.git "$HOME/.config/opencode/skills/threejs-skills"
ensure_git https://github.com/anthropics/skills.git "$HOME/.config/opencode/skills/webapp-testing"

say "LinkedIn skills bundle"
LINKEDIN_DIR="$HOME/.local/share/skills-sources/linkedin-skills"
ensure_git https://github.com/sergebulaev/linkedin-skills.git "$LINKEDIN_DIR"
if [[ -d "$LINKEDIN_DIR/skills" ]]; then
  for dir in "$LINKEDIN_DIR"/skills/*/; do
    [[ -f "$dir/SKILL.md" ]] || continue
    name="$(basename "$dir")"
    link_skill_dir "$name" "$dir"
  done
else
  echo "LinkedIn skills not found at $LINKEDIN_DIR/skills (skipped in dry run?)"
fi

say "Other public skill repos"
# hand-raisers is a single-skill repo at its root
HAND_DIR="$HOME/.local/share/skills-sources/hand-raisers"
ensure_git https://github.com/ToolMonsters/hand-raisers.git "$HAND_DIR"
if [[ -f "$HAND_DIR/SKILL.md" ]]; then
  link_skill_dir "hand-raisers" "$HAND_DIR"
fi
clone_sparse_skill "reverse-engineer-anything" https://github.com/morluto/rea.git ".agents/skills/reverse-engineer-anything"
clone_sparse_skill "claude-to-deerflow" https://github.com/bytedance/deer-flow.git "skills/public/claude-to-deerflow"
clone_sparse_skill "unbrowse" https://github.com/unbrowse-ai/unbrowse.git "skills/unbrowse"

say "Dashboard"
if command -v node >/dev/null 2>&1; then
  run node "$ROOT/dashboard/build.mjs"
else
  echo "node not found; skipping dashboard rebuild"
fi

echo
if [[ $DRY_RUN -eq 1 ]]; then
  echo "Dry run complete. Nothing was changed."
else
  echo "Done. Rebuild anytime with: node $ROOT/dashboard/build.mjs"
  echo "Open: $ROOT/dashboard/skills.html"
fi

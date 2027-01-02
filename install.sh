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
Claude Code plugins (Superpowers, Figma, Cloudflare, EGM, Slack), the Go
performance skills in go-optimization-guide/, cloned OpenCode skill collections,
and the LinkedIn skills bundle. Finally rebuilds dashboard/index.html when Node
is available.

Every step is idempotent: re-running updates symlinks and git clones in place,
skips already-installed plugins, and overwrites skills-CLI packages with -y.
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
  # `skills add ... -y` auto-confirms overwrites, so re-running converges on the
  # same installed skill set.
  run npx --yes skills add "$@" -g -a claude-code -a opencode -y --no-telemetry
}

# Cache of `claude plugin list --json` for plugin_installed().
PLUGIN_LIST=""
PLUGIN_LIST_LOADED=0

plugin_installed() {
  local plugin="$1"
  command -v claude >/dev/null 2>&1 || return 1
  if [[ "$PLUGIN_LIST_LOADED" -eq 0 ]]; then
    PLUGIN_LIST="$(claude plugin list --json 2>/dev/null || true)"
    PLUGIN_LIST_LOADED=1
  fi
  # Only a user-scope install counts: a project-scope one is not available elsewhere.
  # Without node the check fails and the plugin is installed again.
  printf '%s' "$PLUGIN_LIST" | node -e '
    const list = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const found = list.some((p) => p.scope === "user" && p.id.startsWith(process.argv[1] + "@"));
    process.exit(found ? 0 : 1);
  ' "$plugin" 2>/dev/null
}

install_plugin() {
  local plugin="$1" marketplace="$2"
  if ! command -v claude >/dev/null 2>&1; then
    printf 'skip plugin %s (claude CLI not found)\n' "$plugin" >&2
    return 0
  fi
  if plugin_installed "$plugin"; then
    printf 'skip plugin %s (already installed)\n' "$plugin"
    return 0
  fi
  run claude plugin install "$plugin" --marketplace "$marketplace" -s user -y
}

ensure_git() {
  local url="$1" dest="$2"
  if [[ -d "$dest/.git" ]]; then
    run git -C "$dest" pull --ff-only || printf 'warning: could not fast-forward %s; keeping existing checkout\n' "$dest" >&2
  elif [[ -e "$dest" ]]; then
    printf 'skip %s (exists and is not a git clone)\n' "$dest"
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
    run git -C "$cache" pull --ff-only || printf 'warning: could not fast-forward %s; keeping existing checkout\n' "$cache" >&2
  elif [[ -e "$cache" ]]; then
    printf 'skip %s (exists and is not a git clone)\n' "$cache"
    return 0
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
add_skill bholmesdev/skills --skill free-disk-space
add_skill yetone/kill-ai-slop --skill kill-ai-slop

say "Claude Code plugin libraries"
install_plugin superpowers anthropics/claude-plugins-official
install_plugin figma anthropics/claude-plugins-official
install_plugin cloudflare cloudflare/skills
install_plugin egm google/elephant-goldfish-model
install_plugin slack slackapi/slack-skills-plugin

say "OpenCode skill collections"
ensure_git https://github.com/AustinZ21/cinematic-skills.git "$HOME/.config/opencode/skills/cinematic-skills"
ensure_git https://github.com/bradautomates/claude-video.git "$HOME/.config/opencode/skills/claude-video"
ensure_git https://github.com/JuneYaooo/rea-video.git "$HOME/.config/opencode/skills/rea-video"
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
clone_sparse_skill "reverse-engineer-anything" https://github.com/morluto/rea.git ".agents/skills/reverse-engineer-anything"
clone_sparse_skill "claude-to-deerflow" https://github.com/bytedance/deer-flow.git "skills/public/claude-to-deerflow"
clone_sparse_skill "unbrowse" https://github.com/unbrowse-ai/unbrowse.git "skills/unbrowse"

say "Go performance skills (go-optimization-guide/)"
for dir in "$ROOT"/go-optimization-guide/*/; do
  [[ -f "$dir/SKILL.md" ]] || continue
  name="$(basename "$dir")"
  link_skill_dir "$name" "${dir%/}"
done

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

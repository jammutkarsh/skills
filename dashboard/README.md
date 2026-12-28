# Skills dashboard

Simple static pages for installed agent skills and their usage, built with [shadcn-html](https://shadcn-html.com/documentation/) components and tokens (CSS inlined into each page).

## Pages

- `index.html` — tiny hub linking to the two views.
- `skills.html` — skills grouped by **Use case** in collapsible sections (state saved in `localStorage`). Includes:
  - sticky navbar with search, **Library dropdown**, scope filter (All scopes / Installed / Local, All scopes by default), and nav
  - **Use case filter bar** directly below the navbar with live counts
  - every library skill is tagged with its use case (and library) so all skills for a use case appear together
  - full-width card grid
  - concise curated English summary + "Stands out" line per card
  - copy icon button in the card title row (copies `Use <skill-name> skill.`)
  - card click opens the skill's local details page (repository link is inside details)
- `skills/<name>.html` — one detail page per skill with summary, standout, metadata and repository/local-file links.
- `usage.html` — total uses and most-used skills.

## Rebuild

```sh
node ~/nwz/skills/dashboard/build.mjs
open ~/nwz/skills/dashboard/skills.html
open ~/nwz/skills/dashboard/usage.html
```

## Curated summaries

- `summaries.mjs` — summaries for the core installed skills.
- `summaries-extra.mjs` — summaries for skills from plugin libraries and synced built-ins.

## Discovery

The build scans:

- `~/.agents/skills` and `~/.claude/skills`
- nested collections in `~/.config/opencode/skills`
- enabled Claude plugins from `~/.claude/settings.json` + `installed_plugins.json` (Superpowers, Matt Pocock Skills, Cloudflare, Figma, EGM, Slack)
- synced built-ins in `~/.claude/skills/synced`

## Usage tracking

Two automatic recorders feed `~/.local/share/skill-usage/events.jsonl`:

- Claude Code: `PostToolUse` hook for the `Skill` tool and `UserPromptExpansion` for `/skill` slash commands in `~/.claude/settings.json`.
- OpenCode: plugin at `~/.config/opencode/plugins/skill-usage/` hooking tool execution before a skill loads.

Historical skill calls were imported once into `history.jsonl` by `~/.local/share/skill-usage/import-history.mjs`. The dashboard reads these logs plus the global skill directories and is independent of any project.

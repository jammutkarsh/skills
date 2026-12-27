# Skills dashboard

Simple static pages for installed agent skills and their usage, built with [shadcn-html](https://shadcn-html.com/documentation/) components and tokens (CSS inlined into each page).

## Pages

- `index.html` — tiny hub linking to the two views.
- `skills.html` — installed skills grouped into collapsible **Libraries** (Superpowers, Matt Pocock Skills, Cloudflare, Anthropic Skills, Claude Built-in, Three.js, Figma, Postman, EGM, Slack, Specular, etc.) and **Use cases** for standalone skills. Includes:
  - sticky navbar with search
  - Installed / Local scope filter (Installed is default; Local shows generated skills)
  - right-side sticky index of libraries and use cases
  - concise curated English summary + "Stands out" line per card
  - copy icon button in the card title row (copies `Use the <skill-name> skill.`)
  - card click opens the skill's local details page (repository link is inside details)
- `skills/<name>.html` — one detail page per skill with summary, standout, metadata and repository/local-file links.
- `usage.html` — total uses and most-used skills.

## Rebuild

```sh
node ~/skills/dashboard/build.mjs
open ~/skills/dashboard/skills.html
open ~/skills/dashboard/usage.html
```

## Curated summaries

- `summaries.mjs` — summaries for the core installed skills.
- `summaries-extra.mjs` — summaries for skills from plugin libraries and synced built-ins.

## Discovery

The build scans:

- `~/.agents/skills` and `~/.claude/skills`
- nested collections in `~/.config/opencode/skills`
- enabled Claude plugins from `~/.claude/settings.json` + `installed_plugins.json` (Superpowers, Matt Pocock Skills, Cloudflare, Figma, Postman, EGM, Slack, Ponytail, Vibe Wise, AutoHarness)
- synced built-ins in `~/.claude/skills/synced`

## Usage tracking

Two automatic recorders feed `~/.local/share/skill-usage/events.jsonl`:

- Claude Code: `PostToolUse` hook for the `Skill` tool and `UserPromptExpansion` for `/skill` slash commands in `~/.claude/settings.json`.
- OpenCode: plugin at `~/.config/opencode/plugins/skill-usage/` hooking tool execution before a skill loads.

Historical skill calls were imported once into `history.jsonl` by `~/.local/share/skill-usage/import-history.mjs`. The dashboard reads these logs plus the global skill directories and is independent of any project.

# skills

Personal agent skills by [jammutkarsh](https://github.com/jammutkarsh), packaged as a Claude Code plugin marketplace.

## Skills dashboard

This repo centrally tracks the installed agent skills for OpenCode and Claude Code:

- [`dashboard/skills.html`](dashboard/skills.html) — skills grouped by use case with collapsible sections, a use-case filter bar below the sticky navbar, a library dropdown in the navbar, sticky search, scope filter (All scopes / Installed / Local, All scopes by default), a checkbox hiding Figma/Cloudflare/EGM/Slack/Claude skills by default, use-case and library tags on every card, inline icon-only copy + repository buttons, and per-skill detail pages.
- [`dashboard/usage.html`](dashboard/usage.html) — tracked skill usage metrics.
- [`dashboard/index.html`](dashboard/index.html) — hub linking both views.

The dashboard is generated from the local skill directories, enabled Claude plugins, synced built-ins, and the skill-usage log:

```sh
node dashboard/build.mjs
```

Collapsed section state is saved in the browser and restored on the next visit.

## Re-install all skills

On a fresh machine, re-install all public skill packages, Claude plugin libraries, OpenCode collections, LinkedIn skills, other public skill repos, and the Go performance skills in [`go-optimization-guide/`](go-optimization-guide/) with:

```sh
./install.sh
```

Use `./install.sh --dry-run` to preview the commands first. The script is idempotent — re-running updates existing symlinks and git clones in place and skips already-installed plugins. It rebuilds the dashboard at the end. Local generated skills and Claude-synced built-ins are not recreated by the script.

## Install

In Claude Code:

```
/plugin marketplace add jammutkarsh/skills
/plugin install ambition@jammutkarsh-skills
```

Or from your shell:

```sh
claude plugin marketplace add jammutkarsh/skills
claude plugin install ambition@jammutkarsh-skills
```

Get later changes with `/plugin marketplace update jammutkarsh-skills`, or `claude plugin update ambition@jammutkarsh-skills` from your shell.

## Plugins

### ambition

Lift a task or prompt toward a more ambitious version. Distils Felix Rieseberg's [How to be more ambitious](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/).

| Skill | Purpose |
|---|---|
| `/ambition:ambition` | Entry point: picks the axis, lifts the ask, then runs it. |
| `/ambition:ambition-altitude` | Climb from the task to the outcome behind it. |
| `/ambition:ambition-depth` | Hold work to a top expert's standard. |
| `/ambition:ambition-range` | Borrow methods from other fields. |

These skills run only when you invoke them.

### go-performance

Six conditional Go performance skills distilled from the [Go Optimization Guide](https://github.com/astavonin/go-optimization-guide) ([goperf.dev](https://goperf.dev)). Each pattern reference keeps the guide's own "when to use / when to avoid" conditions up front and wires in the tools as runnable scripts.

| Skill | Purpose |
|---|---|
| `/go-performance:go-perf-workflow` | Start here: measure → profile → change one → verify loop, benchmarking/load testing, profiling diagnostics, review checklist |
| `/go-performance:go-memory-efficiency` | Pooling, preallocation, field alignment/false sharing, interface boxing, zero-copy/mmap, GC tuning, escape analysis |
| `/go-performance:go-concurrency-efficiency` | Worker pools, atomics vs mutexes, lazy init, immutable sharing, context |
| `/go-performance:go-io-efficiency` | `bufio` buffering and batching |
| `/go-performance:go-network-performance` | net/http & net.Conn tuning, 10K+ connections, scheduler, resilience, long-lived leaks, transports, sockets/DNS/TLS, observability |
| `/go-performance:go-build-and-versions` | Compiler/linker flags and Go 1.24–1.27 performance findings |

Install either through the plugin marketplace:

```sh
claude plugin marketplace add jammutkarsh/skills
claude plugin install go-performance@jammutkarsh-skills
```

or with `./install.sh`, which symlinks the six skills from `go-optimization-guide/` into `~/.agents/skills` and `~/.claude/skills`. Use one path or the other — doing both registers the same six skills twice (the dashboard dedupes by name; Claude Code may list duplicates).

See [`go-optimization-guide/README.md`](go-optimization-guide/README.md) for scripts, evals, and design notes.

## Without the marketplace

Copy or symlink `skills/<name>/` (or each skill folder under `go-optimization-guide/`) into `~/.claude/skills/`. Keep the four `ambition*` skills together: `ambition` reads its siblings by relative path. `./install.sh` does the symlinking for you, including the six Go performance skills.

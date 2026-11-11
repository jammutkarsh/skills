# skills

Personal agent skills by [jammutkarsh](https://github.com/jammutkarsh), packaged as a Claude Code plugin marketplace.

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

## Without the marketplace

Copy or symlink `skills/<name>/` into `~/.claude/skills/`. Keep the four `ambition*` skills together: `ambition` reads its siblings by relative path.

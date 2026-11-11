# skills

Personal agent skills. One directory per skill under `skills/`.

| Skill | Purpose |
|---|---|
| `ambition` | Lift a task or prompt toward a more ambitious version; picks the axis. |
| `ambition-altitude` | Climb from the task to the outcome behind it. |
| `ambition-depth` | Hold work to a top expert's standard. |
| `ambition-range` | Borrow methods from other fields. |

The ambition set distils Felix Rieseberg's [How to be more ambitious](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/).

## Install

Symlink the skills into Claude Code. Keep the `ambition*` skills together: `ambition` reads its siblings by relative path.

```sh
for s in skills/*/; do ln -sfn "$PWD/${s%/}" ~/.claude/skills/"$(basename "$s")"; done
```

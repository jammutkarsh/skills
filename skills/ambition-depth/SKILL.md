---
name: ambition-depth
description: Hold work to a top expert's standard — raw material, professional instruments, an outside judge.
argument-hint: "<task or prompt>"
disable-model-invocation: true
---

**Depth** is the task done the way the field's best would do it, until even they might learn something. Deeper, not bigger: goal, rigor and evidence rise while scope stays what the task needs.

## Steps

1. **Professional.** What would a top professional do here that the task doesn't ask for? Candidates:
   - a stretch target: a number well past the ask (load in 5s → 200ms), treated as solvable; on apparent impossibility keep going and log each attempt
   - a challenge: turn "we believe churn is an onboarding problem" into a hypothesis and try to reproduce it from raw data
   - a blind spot: find what nobody has named, such as the earliest churn signal, and show it predicts on data it never saw
2. **Material.** The rawest source they would start from — logs, source data, primary documents — not the digest you were handed.
3. **Instruments.** The methods and tools they would use. A professional voice isn't a professional method: where you would reach for a markdown table and an expert would use a database, a statistical model, a profiler or a simulation, use theirs.
4. **Judge.** What other than you could show the result right: a test suite, a benchmark, held-out data, a reference implementation, a domain expert. Prefer one you can run for instant feedback.

   Done when steps 1–4 each have a concrete answer: a named target, dataset, tool and judge.

5. **Rewrite** the task to ask for exactly those answers: the lifted ask. When the input is a prompt, stop here.
6. **Run** it with the judge in the loop. Done when the judge has run, or the missing judge is named.

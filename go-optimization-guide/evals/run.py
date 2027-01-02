#!/usr/bin/env python3
"""Run the eval prompts through `claude -p` with only these six skills as a temp plugin.

For each prompt it reports which skill was invoked and saves the answer; grade answers
against the assertions in evals.json by reading them. Should-not-trigger prompts check
for false picks. Your own user-level skills and plugins stay loaded as competitors.

Usage: run.py [--model sonnet] [--only 3,11] [--jobs 5] [--out DIR]
Exit status is 1 if a skill was missed, falsely picked, or a run failed.
"""
import argparse
import concurrent.futures as cf
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

SUITE = pathlib.Path(__file__).resolve().parent.parent

PLUGIN = "goperf-eval"

SHOULD_NOT_TRIGGER = [
    "Add a /healthz endpoint to my Go HTTP server that returns 200 and the text ok. Just show the code.",
    "My Go test fails with 'context canceled' after I refactored the handler. How do I find out which caller cancels it?",
    "How do I structure a Go module with cmd/ and internal/ directories?",
    "Write a table-driven test for a Go function that parses durations like '1h30m'.",
]


def run(key, prompt, args, plugin, cwd):
    cmd = ["claude", "-p", prompt, "--model", args.model,
           "--plugin-dir", str(plugin), "--add-dir", str(plugin),
           "--output-format", "stream-json", "--verbose", "--max-turns", "10",
           "--strict-mcp-config", "--no-session-persistence",
           "--allowedTools", "Skill", "Read",
           "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "Agent", "WebFetch", "WebSearch"]
    try:
        p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=420)
        out, err, why = p.stdout, p.stderr, f"no result, claude exited {p.returncode}"
    except subprocess.TimeoutExpired as e:
        out, err = (s.decode(errors="replace") if isinstance(s, bytes) else s or "" for s in (e.stdout, e.stderr))
        why = "timed out"
    (args.out / f"{key}.jsonl").write_text(out)
    if err.strip():
        (args.out / f"{key}.stderr").write_text(err)
        why += ": " + err.strip().splitlines()[-1][:200]

    skills, answer, error = [], "", why
    for line in out.splitlines():
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        if msg.get("type") == "assistant":
            for c in msg["message"]["content"]:
                if c.get("type") == "tool_use" and c["name"] == "Skill":
                    skills.append(c["input"].get("skill", ""))
        elif msg.get("type") == "result":
            answer = msg.get("result") or ""
            error = ""
            if msg.get("is_error") or not answer:
                # API failures arrive as subtype "success" with the reason in the result text.
                error = " ".join(answer.split())[:200] or msg.get("subtype") or "empty answer"
    (args.out / f"{key}.md").write_text(f"# prompt\n\n{prompt}\n\n# skills\n\n{skills}\n\n# answer\n\n{answer}\n")
    return skills, error


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="sonnet")
    ap.add_argument("--only", help="comma-separated eval ids (skips should-not-trigger prompts)")
    ap.add_argument("--jobs", type=int, default=5)
    ap.add_argument("--out", type=pathlib.Path, help="results directory (default: a new temp dir)")
    args = ap.parse_args()
    args.out = (args.out or pathlib.Path(tempfile.mkdtemp(prefix="goperf-evals-"))).resolve()
    args.out.mkdir(parents=True, exist_ok=True)

    evals = json.loads((SUITE / "evals" / "evals.json").read_text())["evals"]
    ours = sorted(p.parent.name for p in SUITE.glob("*/SKILL.md"))
    jobs = [(str(e["id"]), e["prompt"], e["skill"]) for e in evals]
    if args.only:
        wanted = {i.strip() for i in args.only.split(",")}
        unknown = wanted - {j[0] for j in jobs}
        if unknown:
            ap.error(f"unknown eval ids: {', '.join(sorted(unknown))}")
        jobs = [j for j in jobs if j[0] in wanted]
    else:
        jobs += [(f"not{i}", p, None) for i, p in enumerate(SHOULD_NOT_TRIGGER, 1)]

    with tempfile.TemporaryDirectory(prefix="goperf-plugin-") as tmp:
        plugin, cwd = pathlib.Path(tmp, "plugin"), pathlib.Path(tmp, "cwd")
        cwd.mkdir()
        for name in ours:
            shutil.copytree(SUITE / name, plugin / "skills" / name)
        (plugin / ".claude-plugin").mkdir()
        (plugin / ".claude-plugin" / "plugin.json").write_text(json.dumps({"name": PLUGIN, "version": "0.0.0"}))

        with cf.ThreadPoolExecutor(args.jobs) as pool:
            results = list(pool.map(lambda j: run(j[0], j[1], args, plugin, cwd), jobs))

    hits = positives = false_picks = negatives = errors = 0
    for (key, _, want), (skills, error) in zip(jobs, results):
        names = [s.split(":")[-1] for s in skills]
        if want:
            positives += 1
            ok = f"{PLUGIN}:{want}" in skills
            hits += ok
            # An installed copy of the same skill may be out of date, so it does not count.
            status = "PASS" if ok else "OTHER-COPY" if want in names else "MISS"
        else:
            negatives += 1
            bad = any(n in ours for n in names)
            false_picks += bad
            status = "FALSE-PICK" if bad else "PASS"
        if error:
            errors += 1
            status += f" ERROR({error})"
        print(f"{key:>5}  {status:<10}  want={want or '-'}  got={skills}")
    print(f"\nexpected skill loaded: {hits}/{positives}; false picks: {false_picks}/{negatives}; errored runs: {errors}")
    print(f"answers: {args.out}")
    return 1 if hits < positives or false_picks or errors else 0


if __name__ == "__main__":
    sys.exit(main())

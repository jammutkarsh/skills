#!/usr/bin/env node
// Builds simple static pages: skills (grouped by library + use case) and usage metrics.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUMMARIES } from "./summaries.mjs";
import { EXTRA_SUMMARIES } from "./summaries-extra.mjs";

const home = os.homedir();
const here = path.dirname(fileURLToPath(import.meta.url));

const CATEGORIES = [
  {
    id: "projections",
    title: "Projections",
    blurb: "Seeing systems and what a change reshapes, with GitHub Projections.",
    members: ["projections-explore", "pr-change-projection"],
  },
  {
    id: "ui",
    title: "Design",
    blurb: "Interfaces, motion, visual systems, 3D and generative UI.",
    members: [
      "openui", "transitions-dev", "transitions-ds", "transitions-polish",
      "transitions-ui-generation", "frontend-design", "desktop-app-ui-design",
      "web-artifacts-builder", "theme-factory", "brand-guidelines", "canvas-design",
      "algorithmic-art", "kill-ai-slop", "design-an-interface", "prototype",
    ],
  },
  {
    id: "video",
    title: "Video",
    blurb: "Directing, editing, motion, audio and video analysis.",
    members: [
      "cinetic", "cinetic-studio", "ffmpeg-skill", "watch", "rea-video",
      "still-to-film", "shot-director", "slack-gif-creator",
    ],
  },
  {
    id: "code",
    title: "Code",
    blurb: "Reviewing, changing, committing and shipping code.",
    members: [
      "code-review", "china-code-review", "china-code-review-delegate",
      "github-pr-review-posting", "git-workflow", "resolving-merge-conflicts",
      "diagnosing-bugs", "minimal-code-diff", "ci-speed-tuning", "go-conventions",
      "post-deploy-verification", "secret-exposure-response",
      "repo-consolidation-discussion",
    ],
  },
  {
    id: "bugs",
    title: "Bugs",
    blurb: "Finding, confirming and reproducing bugs.",
    members: [
      "bug-classification", "bug-confirmation", "byom", "code-analysis",
      "harness-generation", "incremental-modeling", "spec-generation",
      "specular-lite", "tla-checking-workflow", "tla-trace-workflow",
      "validation-workflow", "writing-modeling-guidance", "reverse-engineer-anything",
    ],
  },
  {
    id: "testing",
    title: "Testing",
    blurb: "Testing apps, browsers, terminals and performance.",
    members: [
      "tui-test", "webapp-testing", "browser-ui-testing", "tdd",
      "business-logic-tests", "web-perf", "benchmark-on-target-hardware", "unbrowse",
    ],
  },
  {
    id: "performance",
    title: "Performance",
    blurb: "Profiling, allocations, concurrency, I/O and network tuning for Go services.",
    members: [
      "go-perf-workflow", "go-memory-efficiency", "go-concurrency-efficiency",
      "go-io-efficiency", "go-network-performance", "go-build-and-versions",
    ],
  },
  {
    id: "cloud",
    title: "Cloud",
    blurb: "Cloudflare, infrastructure, deployment and platform ops.",
    members: [
      "agents-sdk", "basin", "cf-cli", "cloudflare", "cloudflare-app-bootstrap",
      "cloudflare-email-service", "cloudflare-one", "cloudflare-one-migrations",
      "domain-move-cutover", "durable-objects", "frameworks-on-cloudflare",
      "gateway-workers", "k2", "nextjs-cache-failures", "nextjs-on-cloudflare",
      "sandbox-migrate-to-next", "sandbox-next", "sandbox-stable", "turnstile-spin",
      "workers-best-practices", "workers-development", "workers-profiling",
      "wrangler", "argocd", "infisical",
    ],
  },
  {
    id: "ai",
    title: "AI",
    blurb: "Model APIs, MCP, agents, skills and web access for agents.",
    members: [
      "claude-api", "mcp-builder", "claude-to-deerflow", "skill-creator",
      "writing-great-skills", "setup-matt-pocock-skills",
      "template-skill",
    ],
  },
  {
    id: "execution",
    title: "Execution",
    blurb: "Subagents, handoffs, EGM and carrying plans through to delivery.",
    members: [
      "ask-questions-at-the-end", "claude-handoff", "dispatching-parallel-agents",
      "executing-plans", "handoff", "implement", "subagent-driven-development",
      "subagent-feature-delegation",
    ],
  },
  {
    id: "architecture",
    title: "Architecture",
    blurb: "LLD/HLD, codebase design, domain models and design decisions.",
    members: [
      "codebase-design", "combine-dont-choose", "domain-modeling",
      "grill-with-docs", "improve-codebase-architecture",
    ],
  },
  {
    id: "planning",
    title: "Planning",
    blurb: "Brainstorming, grilling, specs, tickets and roadmaps.",
    members: [
      "brainstorming", "github-project-backlog", "grill-me", "grilling",
      "jira-ticket-writing", "to-spec", "to-tickets", "triage", "wayfinder",
      "writing-plans",
    ],
  },
  {
    id: "meta",
    title: "Meta",
    blurb: "Skill routing, usage guidance and meta-workflows.",
    members: [
      "ambition", "ambition-altitude", "ambition-depth", "ambition-range",
      "ask-matt",
    ],
  },
  {
    id: "career",
    title: "Career",
    blurb: "Job search, applications and skill-gap planning.",
    members: ["job-application-assistant", "scrape", "upskill"],
  },
  {
    id: "linkedin",
    title: "LinkedIn",
    blurb: "Posts, comments, replies, hooks and content planning.",
    members: [
      "linkedin-comment-drafter", "linkedin-content-planner",
      "linkedin-employee-advocacy", "linkedin-engager-analytics",
      "linkedin-hook-extractor", "linkedin-humanizer", "linkedin-interviewer",
      "linkedin-post-writer", "linkedin-profile-optimizer",
      "linkedin-reply-handler", "linkedin-repurposer", "linkedin-thread-monitor",
    ],
  },
  {
    id: "writing",
    title: "Writing",
    blurb: "Research, co-authoring, editing, comms and learning.",
    members: [
      "research", "doc-coauthoring", "edit-article", "internal-comms", "teach",
      "stakeholder-research-briefing", "chase-referenced-context",
      "discernment-nudge", "academy-guide",
    ],
  },
  {
    id: "documents",
    title: "Documents",
    blurb: "Office files, PDFs, spreadsheets and database access.",
    members: ["docx", "pdf", "pptx", "xlsx", "database-access"],
  },
  {
    id: "local",
    title: "Local",
    blurb: "Disk cleanup, Mac diagnostics and terminal control.",
    members: ["free-disk-space", "mac-performance-diagnostics", "kero"],
  },
  {
    id: "slack",
    title: "Slack",
    blurb: "Building, deploying, testing and using Slack apps.",
    members: [
      "block-kit", "create-slack-app", "deploy-slack-app", "slack-api",
      "slack-cli", "slack-docs", "slack-messaging", "slack-search", "test-slack-app",
    ],
  },
];

// New skills discovered from plugins / synced built-ins mapped into use cases.
const EXTRA_CATEGORY_BY_SKILL = {
  // superpowers
  "brainstorming": "planning", "diagnosing-superpowers": "meta",
  "dispatching-parallel-agents": "execution", "executing-plans": "execution",
  "finishing-a-development-branch": "code", "receiving-code-review": "code",
  "requesting-code-review": "code", "subagent-driven-development": "execution",
  "systematic-debugging": "bugs", "test-driven-development": "testing",
  "using-git-worktrees": "code", "using-superpowers": "meta",
  "verification-before-completion": "testing", "writing-plans": "planning",
  "writing-skills": "ai",
  // EGM
  "egm": "execution", "egm-bootstrap": "execution", "egm-brainstorm": "execution",
  "egm-draft": "execution", "egm-drift-report": "execution", "egm-in-chat": "execution",
  "egm-lite": "execution", "egm-resolve": "execution", "egm-review": "execution",
  "egm-review-loop": "execution",
  // synced Claude built-ins
  "android-widget-builder": "ui", "iphone-widget-builder": "ui",
  "built-in-browser": "testing", "chrome-browser": "testing", "computer-use": "testing",
  "deep-research": "writing", "docs": "documents", "google-workspace": "documents",
  "git-commit-organizer": "code", "import-memory": "ai", "mochi-cards": "writing",
  "morning": "planning",
  // figma
  "figma-3d-transforms": "ui", "figma-code-connect": "ui", "figma-code-workflows": "ui",
  "figma-create-new-file": "ui", "figma-design-to-code": "ui", "figma-generate-design": "ui",
  "figma-generate-diagram": "ui", "figma-generate-library": "ui", "figma-generative-plugins": "ui",
  "figma-implement-motion": "ui", "figma-shaders": "ui", "figma-spec": "ui",
  "figma-swiftui": "ui", "figma-use": "ui", "figma-use-figjam": "ui",
  "figma-use-motion": "ui", "figma-use-slides": "ui", "generate-project-plan": "ui",
  "video-interaction-mapper": "ui",
  // cloudflare plugin extra
  "sandbox-sdk": "cloud",
  // matt pocock new plugin skills
  "batch-grill-me": "planning", "git-guardrails-claude-code": "code", "loop-me": "execution",
  "migrate-to-shoehorn": "code", "obsidian-vault": "writing", "qa": "testing",
  "request-refactor-plan": "planning", "scaffold-exercises": "writing",
  "setup-pre-commit": "code", "setup-ts-deep-modules": "code", "to-questionnaire": "planning",
  "ubiquitous-language": "architecture", "wizard": "planning", "writing-beats": "writing",
  "writing-fragments": "writing", "writing-shape": "writing",
  "reset": "meta",
};

const CLOUDFLARE_SKILLS = new Set([
  "agents-sdk", "basin", "cf-cli", "cloudflare", "cloudflare-app-bootstrap",
  "cloudflare-email-service", "cloudflare-one", "cloudflare-one-migrations",
  "durable-objects", "frameworks-on-cloudflare", "gateway-workers", "k2",
  "nextjs-on-cloudflare", "sandbox-migrate-to-next", "sandbox-next",
  "sandbox-stable", "turnstile-spin", "web-perf", "workers-best-practices",
  "workers-development", "workers-profiling", "wrangler",
]);

const PUBLIC_REPOS = {
  "claude-to-deerflow": "https://github.com/bytedance/deer-flow",
  "kero": "https://github.com/egoist/kero",
  "reverse-engineer-anything": "https://github.com/morluto/rea",
  "unbrowse": "https://github.com/unbrowse-ai/unbrowse",
};

const REPO_LIBRARY = {
  "mattpocock/skills": "Matt Pocock Skills",
  "specular-org/Specular": "Specular",
  "Jakubantalik/transitions.dev": "transitions.dev",
  "ai-job-search-dev/ai-job-search": "AI Job Search",
  "alibaba/open-code-review": "Open Code Review",
  "Leonxlnx/cinetic": "Cinetic",
  "thesysdev/skills": "OpenUI",
  "microsoft/tui-test": "TUI Test",
  "kajisho5/ffmpeg-skill": "FFmpeg",
  "vercel-labs/skills": "Vercel Skills",
  "bholmesdev/skills": "bholmesdev",
  "yetone/kill-ai-slop": "Kill AI Slop",
  "cloudflare/skills": "Cloudflare",
  "anthropics/skills": "Anthropic Skills",
  "AustinZ21/cinematic-skills": "Cinematic Skills",
  "JuneYaooo/rea-video": "REA Video",
  "bradautomates/claude-video": "Claude Video",
  "sergebulaev/linkedin-skills": "LinkedIn Skills",
  "jammutkarsh/skills": "Ambition",
  "bytedance/deer-flow": "DeerFlow",
  "morluto/rea": "REA",
  "unbrowse-ai/unbrowse": "Unbrowse",
  "egoist/kero": "Kero",
};

// Go performance skills live in this repo under go-optimization-guide/; they
// share the repo with the ambition skills, so identify them by name.
const GO_GUIDE_SKILLS = new Set([
  "go-perf-workflow", "go-memory-efficiency", "go-concurrency-efficiency",
  "go-io-efficiency", "go-network-performance", "go-build-and-versions",
]);

function libraryFor(name, repoUrl) {
  if (GO_GUIDE_SKILLS.has(name)) return "Go Optimization Guide";
  return REPO_LIBRARY[repoSlug(repoUrl)] || "";
}

const PLUGIN_LIBRARIES = {
  "go-performance": { name: "Go Optimization Guide", repo: "https://github.com/jammutkarsh/skills" },
  "superpowers": { name: "Superpowers", repo: "https://github.com/obra/superpowers" },
  "mattpocock-skills": { name: "Matt Pocock Skills", repo: "https://github.com/mattpocock/skills" },
  "cloudflare": { name: "Cloudflare", repo: "https://github.com/cloudflare/skills" },
  "figma": { name: "Figma", repo: "https://github.com/anthropics/claude-plugins-official" },
  "egm": { name: "EGM", repo: "https://github.com/google/elephant-goldfish-model" },
  "slack": { name: "Slack", repo: "https://github.com/slackapi/slack-skills-plugin" },
  "frontend-design": { name: "Anthropic Skills", repo: "https://github.com/anthropics/skills" },
};

function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  const fm = match ? match[1] : "";
  const lines = fm.split(/\r?\n/);
  let name = "";
  let description = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nameMatch = line.match(/^name:\s*(.+)$/);
    if (nameMatch) name = nameMatch[1].trim().replace(/^["']|["']$/g, "");
    const descMatch = line.match(/^description:\s*(.*)$/);
    if (descMatch) {
      const rest = descMatch[1].trim();
      if (/^[>|][+-]?$/.test(rest) || rest === "") {
        const parts = [];
        for (let j = i + 1; j < lines.length; j++) {
          if (/^\S/.test(lines[j])) break;
          parts.push(lines[j].trim());
          i = j;
        }
        description = parts.join(" ");
      } else {
        description = rest;
      }
      description = description
        .replace(/^["']|["']$/g, "")
        .replace(/^[>|][+-]?\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
    }
  }
  return { name, description };
}

function findSkillFiles(dir, depth = 0, maxDepth = 5) {
  const found = [];
  if (depth > maxDepth) return found;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === "SKILL.md") found.push(full);
    else if (entry.isDirectory()) found.push(...findSkillFiles(full, depth + 1, maxDepth));
  }
  return found;
}

function normalizeRepoUrl(url) {
  if (!url) return "";
  let out = url.trim().replace(/\.git$/, "");
  if (out.startsWith("git@github.com:")) out = "https://github.com/" + out.slice("git@github.com:".length);
  if (out.startsWith("http://")) out = "https://" + out.slice("http://".length);
  return out;
}

function repoSlug(url) {
  const m = String(url || "").match(/github\.com[/:]([^/]+)\/([^/#?]+)/);
  return m ? `${m[1]}/${m[2]}` : "";
}

function gitRepoForSkill(skillFile) {
  let dir = path.dirname(fs.realpathSync(skillFile));
  while (dir.startsWith(home)) {
    if (fs.existsSync(path.join(dir, ".git"))) {
      try {
        const url = execFileSync("git", ["-C", dir, "remote", "get-url", "origin"], {
          encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
        }).trim();
        if (url) return normalizeRepoUrl(url);
      } catch {}
      return "";
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return "";
}

function loadLockSources() {
  const lockFile = path.join(home, ".agents", ".skill-lock.json");
  const map = new Map();
  try {
    const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
    for (const [name, entry] of Object.entries(lock.skills || {})) {
      const url = normalizeRepoUrl(entry.sourceUrl);
      const key = entry.source || repoSlug(url);
      if (url || key) map.set(name, { url, library: libraryFor(name, url) || REPO_LIBRARY[key] });
    }
  } catch {}
  return map;
}

function loadEnabledPluginSkills() {
  const out = [];
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(home, ".claude", "settings.json"), "utf8"));
    const enabled = settings.enabledPlugins || {};
    const installed = JSON.parse(fs.readFileSync(path.join(home, ".claude", "plugins", "installed_plugins.json"), "utf8")).plugins || {};
    const seenPaths = new Set();
    for (const [pluginKey, instances] of Object.entries(installed)) {
      if (!enabled[pluginKey]) continue;
      const pluginName = pluginKey.split("@")[0];
      const libInfo = PLUGIN_LIBRARIES[pluginName] || { name: pluginName, repo: "" };
      for (const inst of instances) {
        const base = inst.installPath;
        if (!base || !fs.existsSync(base)) continue;
        for (const skillFile of findSkillFiles(base, 0, 5)) {
          const real = fs.realpathSync(skillFile);
          if (seenPaths.has(real)) continue;
          seenPaths.add(real);
          out.push({ path: skillFile, library: libInfo.name, repoUrl: libInfo.repo, agent: "Claude Code", fromPlugin: true });
        }
      }
    }
  } catch {}
  return out;
}

function loadSyncedSkills() {
  const out = [];
  const syncedRoot = path.join(home, ".claude", "skills", "synced");
  if (!fs.existsSync(syncedRoot)) return out;
  const manifests = new Map();
  for (const entry of fs.readdirSync(syncedRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const mf = path.join(syncedRoot, entry.name, "manifest.json");
    if (!fs.existsSync(mf)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(mf, "utf8"));
      for (const s of manifest.skills || []) manifests.set(s.skillId, s);
    } catch {}
  }
  for (const skillFile of findSkillFiles(syncedRoot, 0, 5)) {
    const dirName = path.basename(path.dirname(skillFile));
    const meta = manifests.get(dirName);
    const isAnthropic = meta?.source === "anthropic";
    out.push({
      path: skillFile,
      library: isAnthropic ? "Anthropic Skills" : "Claude Built-in",
      repoUrl: isAnthropic ? "https://github.com/anthropics/skills" : "https://github.com/anthropics/claude-plugins-official",
      agent: "Claude Code",
      fromSynced: true,
    });
  }
  return out;
}

function collectSkills(lockSources) {
  const candidates = [];
  // Global skill directories
  for (const root of [path.join(home, ".agents", "skills"), path.join(home, ".claude", "skills")]) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "synced") continue;
      const skillFile = path.join(root, entry.name, "SKILL.md");
      if (!fs.existsSync(skillFile)) continue;
      const text = fs.readFileSync(skillFile, "utf8");
      const { name: fmName, description } = parseFrontmatter(text);
      const name = fmName || entry.name;
      const lock = lockSources.get(name);
      const repoUrl = lock?.url || PUBLIC_REPOS[name] || (CLOUDFLARE_SKILLS.has(name) ? "https://github.com/cloudflare/skills" : "") || gitRepoForSkill(skillFile) || "";
      let library = lock?.library || "";
      if (!library && CLOUDFLARE_SKILLS.has(name)) library = "Cloudflare";
      if (!library && repoUrl) library = libraryFor(name, repoUrl);
      candidates.push({
        path: skillFile, name, description, repoUrl, library,
        agent: root.endsWith(".agents/skills") ? "OpenCode" : "Claude Code",
        fromLocalDir: !repoUrl,
      });
    }
  }
  // OpenCode nested skill collections
  const opencodeRoot = path.join(home, ".config", "opencode", "skills");
  if (fs.existsSync(opencodeRoot)) {
    for (const skillFile of findSkillFiles(opencodeRoot, 0, 5)) {
      const text = fs.readFileSync(skillFile, "utf8");
      const { name: fmName, description } = parseFrontmatter(text);
      const name = fmName || path.basename(path.dirname(skillFile));
      const repoUrl = gitRepoForSkill(skillFile) || "";
      const library = libraryFor(name, repoUrl);
      candidates.push({ path: skillFile, name, description, repoUrl, library, agent: "OpenCode" });
    }
  }
  // Enabled Claude plugins
  for (const p of loadEnabledPluginSkills()) {
    const text = fs.readFileSync(p.path, "utf8");
    const { name: fmName, description } = parseFrontmatter(text);
    candidates.push({
      ...p,
      name: fmName || path.basename(path.dirname(p.path)),
      description,
    });
  }
  // Synced built-in Claude skills
  for (const p of loadSyncedSkills()) {
    const text = fs.readFileSync(p.path, "utf8");
    const { name: fmName, description } = parseFrontmatter(text);
    candidates.push({
      ...p,
      name: fmName || path.basename(path.dirname(p.path)),
      description,
    });
  }

  const byName = new Map();
  const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const similar = (a, b) => {
    const x = norm(a), y = norm(b);
    if (!x || !y) return false;
    return x === y || x.slice(0, 90) === y.slice(0, 90);
  };
  const push = (cand) => {
    const existingList = byName.get(cand.name) || [];
    for (const existing of existingList) {
      const sameLib = (existing.library || "") === (cand.library || "");
      if (sameLib || similar(existing.description, cand.description)) {
        existing.agents.add(cand.agent);
        existing.paths.add(cand.path);
        if (!existing.description && cand.description) existing.description = cand.description;
        if (cand.description.length > existing.description.length) existing.description = cand.description;
        if (!existing.repoUrl && cand.repoUrl) existing.repoUrl = cand.repoUrl;
        if (cand.library && !existing.library) existing.library = cand.library;
        if (cand.fromLocalDir === false) existing.fromLocalDir = false;
        return;
      }
    }
    const record = {
      name: cand.name,
      description: cand.description,
      agents: new Set([cand.agent]),
      paths: new Set([cand.path]),
      repoUrl: cand.repoUrl || "",
      library: cand.library || "",
      isLocal: !!cand.fromLocalDir && !cand.fromPlugin && !cand.fromSynced && !cand.repoUrl,
    };
    existingList.push(record);
    byName.set(cand.name, existingList);
  };
  for (const cand of candidates) push(cand);
  return [...byName.values()].flat();
}

function loadUsage() {
  const usageDir = path.join(home, ".local", "share", "skill-usage");
  const files = [path.join(usageDir, "events.jsonl"), path.join(usageDir, "history.jsonl")];
  const bySkill = new Map();
  const byAgent = new Map();
  let total = 0, liveTotal = 0, historyTotal = 0, lastEventAt = null;
  const normalize = (raw) => {
    const s = String(raw || "").trim();
    return s.includes(":") ? s.split(":").pop() : s;
  };
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split("\n").filter(Boolean)) {
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (!e?.skill) continue;
      total++;
      if (e.source === "history" || !e.ts) historyTotal++; else liveTotal++;
      const skill = normalize(e.skill);
      const cur = bySkill.get(skill) || { count: 0, agents: {}, lastUsed: null };
      cur.count++;
      cur.agents[e.agent] = (cur.agents[e.agent] || 0) + 1;
      if (e.ts && (!cur.lastUsed || e.ts > cur.lastUsed)) cur.lastUsed = e.ts;
      if (e.ts && (!lastEventAt || e.ts > lastEventAt)) lastEventAt = e.ts;
      bySkill.set(skill, cur);
      byAgent.set(e.agent, (byAgent.get(e.agent) || 0) + 1);
    }
  }
  return {
    total, liveTotal, historyTotal, lastEventAt,
    bySkill: Object.fromEntries([...bySkill.entries()].sort((a, b) => b[1].count - a[1].count)),
    byAgent: Object.fromEntries([...byAgent.entries()].sort((a, b) => b[1].count - a[1].count)),
  };
}

function cleanText(text) {
  return (text || "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/^\s*[>|-]+\s*/g, "")
    .replace(/^["']|["']$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function autoSummary(description) {
  const text = cleanText(description);
  if (!text) return "";
  const sentences = text.match(/[^.!?]+[.!?]?/g) || [text];
  let out = "";
  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (/mandatory prerequisite|you must invoke|before calling/i.test(s) && out === "") continue;
    if (!out) out = s;
    else if (out.length < 120) out += " " + s;
    if (out.length >= 120) break;
  }
  if (!out) out = text;
  if (out.length > 220) out = out.slice(0, 217).trimEnd() + "…";
  return out;
}

const lockSources = loadLockSources();
const rawSkills = collectSkills(lockSources);
const usage = loadUsage();
const generated = new Date();

// Drop libraries that only have one skill (not a real library grouping).
const libraryCounts = new Map();
for (const s of rawSkills) {
  if (!s.isLocal && s.library) libraryCounts.set(s.library, (libraryCounts.get(s.library) || 0) + 1);
}
for (const s of rawSkills) {
  if (s.library && (s.isLocal || (libraryCounts.get(s.library) || 0) < 2)) s.library = "";
}

const skills = rawSkills.map((s) => {
  const paths = [...s.paths].sort();
  const pathList = paths;
  const skillFilePath = pathList[0];
  const key = s.library ? `${s.library}::${s.name}` : s.name;
  const curated = SUMMARIES[key] || SUMMARIES[s.name] || EXTRA_SUMMARIES[key] || EXTRA_SUMMARIES[s.name] || null;
  const summary = curated?.summary || autoSummary(s.description) || "No description in SKILL.md.";
  const standout = curated?.standout || (s.library ? `Part of the ${s.library} library.` : "");
  return {
    name: s.name,
    description: s.description,
    summary,
    standout,
    curated: !!curated,
    path: skillFilePath,
    agents: [...s.agents].sort(),
    repoUrl: s.repoUrl || "",
    href: s.repoUrl || "file://" + encodeURI(skillFilePath),
    library: s.library || "",
    isLocal: s.isLocal,
    scope: s.isLocal ? "local" : "installed",
  };
});
// Unique slug per visible skill (handles duplicate names across libraries).
const nameCounts = new Map();
for (const s of skills) nameCounts.set(s.name, (nameCounts.get(s.name) || 0) + 1);
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
for (const s of skills) {
  s.slug = nameCounts.get(s.name) > 1 ? `${slugify(s.library || "skill")}-${slugify(s.name)}` : slugify(s.name);
}
const bySlug = new Map(skills.map((s) => [s.slug, s]));

// Categories: use EXTRA map for newly added skills and drop missing.
const categoryByName = new Map();
for (const cat of CATEGORIES) {
  for (const name of cat.members) categoryByName.set(name, cat.id);
}
for (const [key, catId] of Object.entries(EXTRA_CATEGORY_BY_SKILL)) {
  if (!key.includes("::")) categoryByName.set(key, catId);
}
const unknownCategory = new Set();
for (const s of skills) {
  let catId = categoryByName.get(s.name) || "";
  const libKey = `${s.library}::${s.name}`;
  if (EXTRA_CATEGORY_BY_SKILL[libKey]) catId = EXTRA_CATEGORY_BY_SKILL[libKey];
  if (s.name === "reset" && s.library === "Vibe Wise") catId = "meta";
  if (!catId) { unknownCategory.add(`${s.library ? s.library + "::" : ""}${s.name}`); catId = "other"; }
  s.categoryId = catId;
}
if (unknownCategory.size) {
  CATEGORIES.push({ id: "other", title: "Other", blurb: "Uncategorized skills.", members: [] });
}

// Assign skills to library groups or standalone category groups.
const libraryMap = new Map();
for (const s of skills) {
  if (s.library) {
    if (!libraryMap.has(s.library)) libraryMap.set(s.library, { name: s.library, skills: [] });
    libraryMap.get(s.library).skills.push(s);
  }
}
const LIBRARY_ORDER = [
  "Superpowers", "Matt Pocock Skills", "Cloudflare", "Anthropic Skills", "Claude Built-in",
  "Figma", "EGM", "Slack",
  "Specular", "LinkedIn Skills", "transitions.dev", "Cinetic", "AI Job Search",
  "Open Code Review", "Ambition", "Go Optimization Guide", "Cinematic Skills",
];
const libraries = [...libraryMap.values()].sort((a, b) => {
  const ai = LIBRARY_ORDER.indexOf(a.name), bi = LIBRARY_ORDER.indexOf(b.name);
  if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  return a.name.localeCompare(b.name);
});
for (const lib of libraries) lib.skills.sort((a, b) => a.name.localeCompare(b.name));

const byCategory = new Map();
for (const s of skills) {
  const cat = s.categoryId || "other";
  if (!byCategory.has(cat)) byCategory.set(cat, []);
  byCategory.get(cat).push(s);
}
const categories = CATEGORIES
  .map((cat) => {
    const members = (byCategory.get(cat.id) || []).sort((a, b) => a.name.localeCompare(b.name));
    return { ...cat, members };
  })
  .filter((c) => c.members.length > 0);

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const formatNumber = (n) => new Intl.NumberFormat().format(n);

const ICON_COPY = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const ICON_CHECK = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const ICON_LINK = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`;

const layoutCss = `
  *, *::before, *::after { box-sizing: border-box; }
  :root {
    --background: oklch(0.985 0.003 106);
    --foreground: oklch(0.19 0.015 265);
    --card: oklch(0.997 0.002 106);
    --card-foreground: oklch(0.19 0.015 265);
    --primary: oklch(0.52 0.21 267);
    --primary-foreground: oklch(0.985 0.004 260);
    --secondary: oklch(0.955 0.008 265);
    --secondary-foreground: oklch(0.27 0.02 265);
    --muted: oklch(0.955 0.008 265);
    --muted-foreground: oklch(0.50 0.02 265);
    --accent: oklch(0.94 0.02 265);
    --accent-foreground: oklch(0.25 0.04 265);
    --border: oklch(0.90 0.01 265);
    --input: oklch(0.88 0.012 265);
    --ring: oklch(0.62 0.15 265);
    --radius: 0.75rem;
    --shadow-xs: 0 1px 2px 0 hsl(250 20% 20% / 0.05);
    --shadow-sm: 0 1px 2px 0 hsl(250 20% 20% / 0.05), 0 4px 12px -4px hsl(250 20% 20% / 0.08);
  }
  .dark {
    --background: oklch(0.155 0.015 265);
    --foreground: oklch(0.955 0.006 260);
    --card: oklch(0.205 0.016 265);
    --card-foreground: oklch(0.955 0.006 260);
    --primary: oklch(0.78 0.12 255);
    --primary-foreground: oklch(0.18 0.025 265);
    --secondary: oklch(0.265 0.016 265);
    --secondary-foreground: oklch(0.95 0.006 260);
    --muted: oklch(0.255 0.014 265);
    --muted-foreground: oklch(0.73 0.018 260);
    --accent: oklch(0.285 0.022 265);
    --accent-foreground: oklch(0.97 0.006 260);
    --border: oklch(0.325 0.018 265);
    --input: oklch(0.34 0.018 265);
    --ring: oklch(0.68 0.11 255);
    --destructive: oklch(0.70 0.19 22);
    --destructive-foreground: oklch(0.985 0.004 260);
    --radius: 0.75rem;
  }
  html { background: var(--background); }
  body { margin: 0; min-height: 100vh; background: var(--background); color: var(--foreground); font-family: var(--font-sans); -webkit-font-smoothing: antialiased; }
  .site-header { position: sticky; top: 0; z-index: 20; background: color-mix(in srgb, var(--background) 90%, transparent); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); }
  .topbar { background: transparent; }
  .topbar-inner { max-width: none; margin: 0; padding: 0.65rem 2rem; display: flex; align-items: center; gap: 0.75rem 0.85rem; flex-wrap: wrap; }
  .brand { display: inline-flex; align-items: center; gap: 0.5rem; font-weight: 650; font-size: 0.9rem; letter-spacing: -0.01em; color: var(--foreground); text-decoration: none; white-space: nowrap; }
  .brand-mark { width: 1.5rem; height: 1.5rem; display: inline-flex; align-items: center; justify-content: center; border-radius: 0.5rem; background: var(--primary); color: var(--primary-foreground); box-shadow: var(--shadow-xs); }
  .brand-mark svg { width: 0.9rem; height: 0.9rem; }
  .nav-search { flex: 1 1 300px; max-width: 640px; min-width: 200px; position: relative; }
  .nav-search .input { height: 2.4rem; border-radius: 999px; padding-left: 2.4rem; background: var(--card); box-shadow: var(--shadow-xs); }
  .nav-search .input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 18%, transparent); }
  .search-icon { position: absolute; left: 0.85rem; top: 50%; transform: translateY(-50%); color: var(--muted-foreground); pointer-events: none; }
  .topbar-right { display: flex; align-items: center; gap: 0.5rem; margin-left: auto; }
  .select-wrap { position: relative; display: inline-flex; align-items: center; }
  .select-wrap select { appearance: none; -webkit-appearance: none; height: 2.4rem; width: auto; padding: 0 2.1rem 0 0.8rem; border-radius: 999px; background: var(--card); font-size: 0.8125rem; box-shadow: var(--shadow-xs); cursor: pointer; }
  .select-chevron { position: absolute; right: 0.75rem; top: 50%; transform: translateY(-50%); width: 0.9rem; height: 0.9rem; color: var(--muted-foreground); pointer-events: none; }
  .library-select { min-width: 10.5rem; }
  .scope-select { min-width: 7rem; }
  .hide-toggle { display: inline-flex; align-items: center; gap: 0.4rem; white-space: nowrap; cursor: pointer; padding: 0 0.35rem; color: var(--muted-foreground); font-size: 0.78rem; user-select: none; }
  .hide-toggle input { width: 0.95rem; height: 0.95rem; accent-color: var(--primary); cursor: pointer; }
  .hide-toggle:hover { color: var(--foreground); }
  .usecase-bar { border-top: 1px solid var(--border); }
  .usecase-inner { display: flex; align-items: center; gap: 0.35rem; padding: 0.5rem 2rem; overflow-x: auto; scrollbar-width: none; }
  .usecase-inner::-webkit-scrollbar { display: none; }
  .usecase-chip { display: inline-flex; align-items: center; gap: 0.4rem; flex: none; border: 1px solid transparent; background: transparent; color: var(--muted-foreground); padding: 0.34rem 0.7rem; border-radius: 999px; font: inherit; font-size: 0.78rem; font-weight: 550; cursor: pointer; transition: background 150ms ease, color 150ms ease, border-color 150ms ease; }
  .usecase-chip:hover { color: var(--foreground); background: var(--accent); }
  .usecase-chip.active { background: var(--primary); color: var(--primary-foreground); border-color: var(--primary); }
  .usecase-chip .n { font-size: 0.68rem; font-variant-numeric: tabular-nums; color: var(--muted-foreground); }
  .usecase-chip.active .n { color: inherit; opacity: .8; }
  .usecase-chip.filtered-out { display: none; }
  .nav { display: flex; align-items: center; gap: 0.15rem; padding: 0.2rem; border: 1px solid var(--border); border-radius: 999px; background: color-mix(in srgb, var(--card) 70%, transparent); }
  .nav a { color: var(--muted-foreground); text-decoration: none; font-size: 0.8125rem; font-weight: 550; padding: 0.38rem 0.75rem; border-radius: 999px; }
  .nav a:hover { color: var(--foreground); background: var(--accent); }
  .nav a[aria-current="page"] { background: var(--primary); color: var(--primary-foreground); }
  .page { width: 100%; max-width: none; margin: 0; padding: 1.25rem 2rem 4rem; }
  .page-header { display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 1.5rem; }
  .page-header .h1 { margin: 0; }
  .page-sub { margin: 0; color: var(--muted-foreground); }
  .toolbar { display: flex; align-items: center; gap: 1rem; margin: 0 0 1.25rem; }
  .content-layout { display: block; width: 100%; }
  .group-section { margin: 0 0 0.85rem; scroll-margin-top: 7.5rem; background: color-mix(in srgb, var(--card) 38%, transparent); }
  .group-section .collapsible-trigger { padding: 0.8rem 1rem; gap: 0.65rem; font-weight: 600; }
  .group-section .collapsible-trigger:hover { background: var(--accent); color: var(--accent-foreground); }
  .group-section .collapsible-trigger:hover .badge { background: var(--background); color: var(--foreground); }
  .group-section .section-title { font-size: 1.0625rem; font-weight: 650; letter-spacing: -0.01em; line-height: 1.35; }
  .group-section .collapsible-trigger-left { display: flex; align-items: center; gap: 0.65rem; min-width: 0; }
  .group-section .collapsible-chevron { margin-left: auto; color: var(--muted-foreground); }
  .group-section .collapsible-content { padding: 0.85rem 1rem 1rem; color: inherit; }
  .group-section[open] .collapsible-trigger { border-bottom: 1px solid var(--border); border-radius: var(--radius-lg) var(--radius-lg) 0 0; }
  .card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 0.9rem; }
  .skill-card { position: relative; display: flex; flex-direction: column; box-shadow: var(--shadow-xs); transition: border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease; }
  .skill-card:hover { border-color: color-mix(in srgb, var(--primary) 45%, var(--border)); box-shadow: var(--shadow-sm); transform: translateY(-1px); }
  .skill-card .card-header { flex: 1; padding: 1.1rem 1.15rem 0.85rem; gap: 0.45rem; }
  .skill-card .card-footer { padding: 0 1.15rem 1rem; padding-top: 0; flex-wrap: wrap; position: relative; z-index: 1; }
  .card-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.55rem; }
  .card-actions { display: flex; align-items: center; gap: 0.1rem; flex: none; position: relative; z-index: 1; }
  .card-actions .btn { text-decoration: none; color: var(--muted-foreground); }
  .card-actions .btn:hover { color: var(--foreground); }
  .card-tags { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .skill-card .badge { font-size: 0.64rem; line-height: 1.25rem; padding: 0.04rem 0.5rem; }
  .skill-card .tag-usecase { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); color: var(--primary); }
  .skill-card .tag-library { background: var(--secondary); color: var(--secondary-foreground); }
  .skill-name { font-family: var(--font-mono); font-size: 0.875rem; line-height: 1.4; overflow-wrap: anywhere; margin: 0; }
  .skill-name a { color: inherit; text-decoration: none; }
  .skill-name a:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
  .stretched-link::after { content: ""; position: absolute; inset: 0; border-radius: var(--radius-xl); }
  .copy-btn { position: relative; z-index: 1; flex: none; color: var(--muted-foreground); }
  .copy-btn:hover { color: var(--foreground); }
  .copy-btn .icon-check { display: none; }
  .copy-btn.copied .icon-copy { display: none; }
  .copy-btn.copied .icon-check { display: inline-flex; color: var(--primary); }
  .card-description { font-size: 0.855rem; line-height: 1.6; color: var(--muted-foreground); overflow-wrap: anywhere; margin: 0; }
  .card-standout { font-size: 0.8rem; line-height: 1.55; color: var(--muted-foreground); margin: 0; padding-top: 0.1rem; }
  .card-standout .standout-label { display: inline-block; font-size: 0.64rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--primary); margin-right: 0.3rem; vertical-align: 0.05em; }
  .skill-card .btn { text-decoration: none; }
  .hub-grid { max-width: 780px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
  .hub-card { text-decoration: none; color: inherit; display: block; transition: border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease; box-shadow: var(--shadow-xs); }
  .hub-card:hover { border-color: color-mix(in srgb, var(--primary) 45%, var(--border)); box-shadow: var(--shadow-sm); transform: translateY(-1px); }
  .hub-card .card-title { margin: 0; }
  .hub-card .card-description { margin-top: 0.4rem; }
  .muted { color: var(--muted-foreground); }
  .usage-summary { margin: 0 0 1.25rem; color: var(--muted-foreground); }
  .usage-summary strong { color: var(--foreground); }
  .table-container { box-shadow: var(--shadow-xs); }
  .table a { color: var(--foreground); font-family: var(--font-mono); font-size: 0.8125rem; text-decoration: none; }
  .table a:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
  .table .num { text-align: right; font-variant-numeric: tabular-nums; }
  .table .rank { color: var(--muted-foreground); width: 3rem; }
  footer { margin-top: 3rem; color: var(--muted-foreground); font-size: 0.8125rem; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .detail-card .card-header { padding: 1.5rem 1.5rem 1rem; }
  .detail-card .card-content { padding: 1rem 1.5rem; }
  .detail-card .detail-section + .detail-section { border-top: 1px solid var(--border); }
  .detail-card .card-title { font-size: 1rem; margin: 0 0 0.35rem; }
  .detail-card .card-description { font-size: 0.95rem; line-height: 1.7; color: var(--foreground); margin: 0; }
  .detail-card .card-footer { padding: 1rem 1.5rem 1.5rem; border-top: 1px solid var(--border); flex-wrap: wrap; }
  .meta-list { display: grid; grid-template-columns: minmax(110px, 150px) minmax(0, 1fr); gap: 0.6rem 1rem; margin: 0; }
  .meta-list dt { color: var(--muted-foreground); font-size: 0.8125rem; }
  .meta-list dd { margin: 0; min-width: 0; overflow-wrap: anywhere; font-size: 0.875rem; }
  .meta-list a { color: var(--primary); text-underline-offset: 3px; }
  .back-link { display: inline-flex; align-items: center; gap: 0.35rem; margin-bottom: 0.85rem; color: var(--muted-foreground); text-decoration: none; font-size: 0.8125rem; }
  .back-link:hover { color: var(--foreground); }
  .filtered-out { display: none !important; }
  @media (max-width: 640px) {
    .topbar-inner { padding: 0.65rem 1rem; }
    .usecase-inner { padding: 0.5rem 1rem; }
    .page { padding: 1rem 1rem 3rem; }
  }
`;

const vendorCss = [
  "vendor/shadcn-html/default-semantic-tokens.css",
  "vendor/shadcn-html/typography.css",
  "vendor/shadcn-html/card.css",
  "vendor/shadcn-html/button.css",
  "vendor/shadcn-html/badge.css",
  "vendor/shadcn-html/input.css",
  "vendor/shadcn-html/table.css",
  "vendor/shadcn-html/separator.css",
  "vendor/shadcn-html/collapsible.css",
];

const vendorStyles = vendorCss
  .map((href) => fs.readFileSync(path.join(here, href), "utf8"))
  .join("\n");

function page(title, current, body, { base = "", navTools = "", belowNav = "" } = {}) {
  const nav = [
    ["skills.html", "skills", "Skills"],
    ["usage.html", "usage", "Usage"],
  ].map(([href, key, label]) => `<a href="${base}${href}"${current === key ? ' aria-current="page"' : ""}>${label}</a>`).join("\n        ");
  const tools = navTools ? `${navTools}\n      ` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<script>if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.classList.add("dark");</script>
<style>
${vendorStyles}
${layoutCss}
</style>
</head>
<body>
<div class="site-header">
<header class="topbar">
  <div class="topbar-inner">
    <a class="brand" href="${base}index.html"><span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/></svg></span><span>Skills</span></a>
    ${tools}
    <div class="topbar-right">
      <nav class="nav" aria-label="Pages">
        ${nav}
      </nav>
    </div>
  </div>
</header>
${belowNav}
</div>
<div class="page">
  ${body}
  <footer class="muted">Generated ${escapeHtml(generated.toISOString().slice(0, 10))} · Rebuild with <code class="code">node ~/nwz/skills/dashboard/build.mjs</code></footer>
</div>
<script>
document.querySelectorAll(".copy-btn").forEach((button) => {
  button.addEventListener("click", async () => {
    const text = button.dataset.copy;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {}
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { copied = document.execCommand("copy"); } catch {}
      area.remove();
    }
    if (copied) {
      button.classList.add("copied");
      setTimeout(() => button.classList.remove("copied"), 1200);
    }
  });
});

const storageKey = "skills-dashboard:sections";
let savedSections = {};
try { savedSections = JSON.parse(localStorage.getItem(storageKey) || "{}") || {}; } catch {}
const sections = [...document.querySelectorAll("details[data-section]")];
sections.forEach((details) => {
  if (typeof savedSections[details.dataset.section] === "boolean") details.open = savedSections[details.dataset.section];
  details.querySelector("summary")?.addEventListener("click", () => {
    setTimeout(() => {
      const state = {};
      document.querySelectorAll("details[data-section]").forEach((item) => { state[item.dataset.section] = item.open; });
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    }, 0);
  });
});

const search = document.getElementById("skill-search");
const scopeFilter = document.getElementById("scope-filter");
const libraryFilter = document.getElementById("library-filter");
const hideBundled = document.getElementById("hide-bundled");
const chips = [...document.querySelectorAll(".usecase-chip")];
const cards = [...document.querySelectorAll(".skill-card")];
const HIDDEN_LIBRARIES = new Set(["figma", "cloudflare", "egm", "slack", "anthropic-skills", "claude-built-in"]);
let activeUsecase = "all";

const applyFilters = () => {
  const q = (search?.value || "").trim().toLowerCase();
  const scope = scopeFilter?.value || "all";
  const hide = hideBundled?.checked !== false;
  for (const option of libraryFilter?.options || []) {
    if (option.dataset.hiddenLib === "true") option.hidden = hide;
  }
  if (hide && HIDDEN_LIBRARIES.has(libraryFilter?.value)) {
    libraryFilter.value = "all";
  }
  const library = libraryFilter?.value || "all";
  const baseCards = cards.filter((card) =>
    (scope === "all" || card.dataset.scope === scope) &&
    !(hide && HIDDEN_LIBRARIES.has(card.dataset.library)) &&
    (library === "all" || card.dataset.library === library) &&
    (!q || card.dataset.search.includes(q))
  );
  const chipCounts = new Map([["all", baseCards.length]]);
  for (const card of baseCards) {
    chipCounts.set(card.dataset.usecase, (chipCounts.get(card.dataset.usecase) || 0) + 1);
  }
  if (activeUsecase !== "all" && !(chipCounts.get(activeUsecase) > 0)) activeUsecase = "all";
  for (const chip of chips) {
    const id = chip.dataset.usecase;
    const n = chipCounts.get(id) || 0;
    const nEl = chip.querySelector(".n");
    if (nEl) nEl.textContent = n;
    chip.classList.toggle("active", id === activeUsecase);
    const hide = id !== "all" && n === 0 && id !== activeUsecase;
    chip.classList.toggle("filtered-out", hide);
    chip.disabled = hide;
  }
  const sectionCounts = new Map();
  for (const card of cards) {
    const inScope = scope === "all" || card.dataset.scope === scope;
    const inHidden = hide && HIDDEN_LIBRARIES.has(card.dataset.library);
    const inLibrary = library === "all" || card.dataset.library === library;
    const inUsecase = activeUsecase === "all" || card.dataset.usecase === activeUsecase;
    const inQuery = !q || card.dataset.search.includes(q);
    const match = inScope && !inHidden && inLibrary && inUsecase && inQuery;
    card.classList.toggle("filtered-out", !match);
    if (match) sectionCounts.set(card.dataset.usecase, (sectionCounts.get(card.dataset.usecase) || 0) + 1);
  }
  for (const section of sections) {
    const n = sectionCounts.get(section.dataset.usecase) || 0;
    section.classList.toggle("filtered-out", n === 0);
    const badge = section.querySelector("[data-count]");
    if (badge) badge.textContent = n;
    if (n > 0 && (q || library !== "all" || activeUsecase !== "all")) section.open = true;
  }
};

search?.addEventListener("input", applyFilters);
scopeFilter?.addEventListener("change", applyFilters);
libraryFilter?.addEventListener("change", applyFilters);
hideBundled?.addEventListener("change", applyFilters);
chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    activeUsecase = chip.dataset.usecase;
    applyFilters();
    if (activeUsecase !== "all") {
      const section = sections.find((item) => item.dataset.usecase === activeUsecase);
      if (section && !section.classList.contains("filtered-out")) {
        section.open = true;
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });
});
if (search || scopeFilter || libraryFilter || hideBundled) applyFilters();
</script>
</body>
</html>
`;
}

function skillCard(skill) {
  const prompt = `Use the ${skill.name} skill.`;
  const categoryTitle = CATEGORIES.find((c) => c.id === skill.categoryId)?.title || "Other";
  const searchText = `${skill.name} ${skill.summary} ${skill.standout} ${categoryTitle} ${skill.library}`.toLowerCase().replace(/"/g, "&quot;");
  const targetLabel = skill.isLocal ? "Local file" : "Repository";
  return `<article class="card skill-card" data-scope="${skill.scope}" data-usecase="${escapeHtml(skill.categoryId || "other")}" data-library="${escapeHtml(skill.library ? slugify(skill.library) : "")}" data-search="${escapeHtml(searchText)}">
  <div class="card-header">
    <div class="card-title-row">
      <h3 class="card-title skill-name"><a class="stretched-link" href="skills/${skill.slug}.html">${escapeHtml(skill.name)}</a></h3>
      <div class="card-actions">
        <button class="btn copy-btn" type="button" data-variant="ghost" data-size="icon-sm" data-copy="${escapeHtml(prompt)}" aria-label="Copy prompt for ${escapeHtml(skill.name)}" title="Copy: Use the ${escapeHtml(skill.name)} skill."><span class="icon-copy">${ICON_COPY}</span><span class="icon-check">${ICON_CHECK}</span></button>
        <a class="btn repo-btn" data-variant="ghost" data-size="icon-sm" href="${escapeHtml(skill.href)}" target="_blank" rel="noopener" aria-label="${targetLabel} for ${escapeHtml(skill.name)}" title="${targetLabel}">${ICON_LINK}</a>
      </div>
    </div>
    <div class="card-tags">
      <span class="badge tag-usecase" data-variant="outline">${escapeHtml(categoryTitle)}</span>
      ${skill.library ? `<span class="badge tag-library" data-variant="secondary">${escapeHtml(skill.library)}</span>` : ""}
    </div>
    <p class="card-description">${escapeHtml(skill.summary)}</p>
    ${skill.standout ? `<p class="card-standout"><span class="standout-label">Stands out:</span> ${escapeHtml(skill.standout)}</p>` : ""}
  </div>
</article>`;
}

function groupSection({ id, title, members, usecase }) {
  const cards = members.map(skillCard).join("\n");
  return `<details class="collapsible group-section" id="${id}" data-section="${id}" data-usecase="${escapeHtml(usecase)}" open>
  <summary class="collapsible-trigger">
    <span class="collapsible-trigger-left">
      <span class="section-title">${escapeHtml(title)}</span>
      <span class="badge" data-variant="secondary" data-count>${members.length}</span>
    </span>
    <svg class="collapsible-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
  </summary>
  <div class="collapsible-content">
    <div class="card-grid">
${cards}
    </div>
  </div>
</details>`;
}

const installedCount = skills.filter((s) => !s.isLocal).length;
const localCount = skills.filter((s) => s.isLocal).length;

// Hub
const hubHtml = page(
  "Skills",
  "",
  `<div class="page-header">
    <h1 class="h1">Skills</h1>
    <p class="page-sub">${installedCount} installed skills and ${localCount} local skills, with usage kept in a separate view.</p>
  </div>
  <div class="card-grid hub-grid">
    <a class="card hub-card" href="skills.html">
      <div class="card-header">
        <h2 class="card-title">Installed skills</h2>
        <p class="card-description">${installedCount} installed skills grouped into libraries and use cases. Click a card for details, or copy a prompt from the icon button.</p>
      </div>
    </a>
    <a class="card hub-card" href="usage.html">
      <div class="card-header">
        <h2 class="card-title">Usage metrics</h2>
        <p class="card-description">How often each skill has been used across Claude Code and OpenCode.</p>
      </div>
    </a>
  </div>`,
);

// Skills page
const categorySections = categories.map((cat) =>
  groupSection({
    id: `cat-${cat.id}`,
    title: cat.title,
    members: cat.members,
    usecase: cat.id,
  }),
).join("\n");

const HIDDEN_LIBRARY_SLUGS = new Set(["figma", "cloudflare", "egm", "slack", "anthropic-skills", "claude-built-in"]);

const usecaseBar = `<nav class="usecase-bar" aria-label="Use case filter">
  <div class="usecase-inner">
    <button class="usecase-chip active" type="button" data-usecase="all"><span>All</span><span class="n">${skills.length}</span></button>
    ${categories.map((cat) => `<button class="usecase-chip" type="button" data-usecase="${escapeHtml(cat.id)}"><span>${escapeHtml(cat.title)}</span><span class="n">${cat.members.length}</span></button>`).join("\n    ")}
  </div>
</nav>`;

const navTools = `<div class="nav-search">
  <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
  <label class="sr-only" for="skill-search">Search skills</label>
  <input class="input" id="skill-search" type="search" placeholder="Search skills…" autocomplete="off" />
</div>
<div class="select-wrap">
  <label class="sr-only" for="library-filter">Library</label>
  <select class="input scope-select library-select" id="library-filter" title="Filter by library">
    <option value="all" selected>All libraries</option>
    ${libraries.map((lib) => {
      const slug = slugify(lib.name);
      const hidden = HIDDEN_LIBRARY_SLUGS.has(slug);
      return `<option value="${slug}"${hidden ? ' hidden data-hidden-lib="true"' : ""}>${escapeHtml(lib.name)} (${lib.skills.length})</option>`;
    }).join("\n    ")}
  </select>
  <svg class="select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
</div>
<div class="select-wrap">
  <label class="sr-only" for="scope-filter">Skill scope</label>
  <select class="input scope-select" id="scope-filter" title="Filter by scope">
    <option value="all" selected>All scopes</option>
    <option value="installed">Installed</option>
    <option value="local">Local</option>
  </select>
  <svg class="select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
</div>
<label class="hide-toggle" title="Hide Figma, Cloudflare, EGM, Slack and Claude/Anthropic skills">
  <input type="checkbox" id="hide-bundled" checked />
  <span>Hidden</span>
</label>`;

const skillsHtml = page(
  "Installed skills",
  "skills",
  `<div class="content-layout">
    <main>
      ${categorySections}
    </main>
  </div>`,
  { navTools, belowNav: usecaseBar },
);

// Per-skill detail pages
const skillsDir = path.join(here, "skills");
fs.rmSync(skillsDir, { recursive: true, force: true });
fs.mkdirSync(skillsDir, { recursive: true });
for (const skill of skills) {
  const categoryTitle = CATEGORIES.find((c) => c.id === skill.categoryId)?.title || "Other";
  const usageStat = usage.bySkill[skill.name] || { count: 0, lastUsed: null };
  const prompt = `Use the ${skill.name} skill.`;
  const repoValue = skill.repoUrl
    ? `<a href="${escapeHtml(skill.repoUrl)}" target="_blank" rel="noopener">${escapeHtml(skill.repoUrl)}</a>`
    : `<a href="${escapeHtml(skill.href)}" target="_blank" rel="noopener">Local file (no public repository)</a>`;
  const lastUsed = usageStat.lastUsed ? escapeHtml(usageStat.lastUsed.slice(0, 10)) : "—";
  const detailHtml = page(
    `${skill.name} — skill details`,
    "skills",
    `<a class="back-link" href="../skills.html">← Back to skills</a>
  <div class="page-header">
    <h1 class="h1 skill-name" style="font-size:1.75rem;">${escapeHtml(skill.name)}</h1>
    <p class="page-sub">${escapeHtml(categoryTitle)} · ${skill.isLocal ? "Local" : "Installed"}</p>
  </div>
  <article class="card detail-card">
    <div class="card-header detail-section">
      <h2 class="card-title">Summary</h2>
      <p class="card-description">${escapeHtml(skill.summary)}</p>
    </div>
    ${skill.standout ? `<div class="card-content detail-section"><h2 class="card-title">What stands out</h2><p class="card-description">${escapeHtml(skill.standout)}</p></div>` : ""}
    <div class="card-content detail-section">
      <dl class="meta-list">
        <dt>Category</dt><dd>${escapeHtml(categoryTitle)}</dd>
        ${skill.library ? `<dt>Library</dt><dd>${escapeHtml(skill.library)}</dd>` : ""}
        <dt>Installed for</dt><dd>${escapeHtml(skill.agents.join(", "))}</dd>
        <dt>Scope</dt><dd>${skill.isLocal ? "Local generated" : "Installed"}</dd>
        <dt>Uses</dt><dd>${formatNumber(usageStat.count)}</dd>
        <dt>Last used</dt><dd>${lastUsed}</dd>
        <dt>Skill file</dt><dd><code class="code">${escapeHtml(skill.path.replace(home, "~"))}</code></dd>
        <dt>Repository</dt><dd>${repoValue}</dd>
      </dl>
    </div>
    <div class="card-footer">
      <button class="btn copy-btn" type="button" data-variant="outline" data-size="sm" data-copy="${escapeHtml(prompt)}" title="Copy: ${escapeHtml(prompt)}"><span class="icon-copy">${ICON_COPY}</span><span class="icon-check">${ICON_CHECK}</span><span class="copy-label">Copy</span></button>
      <a class="btn" data-variant="ghost" data-size="sm" href="${escapeHtml(skill.href)}" target="_blank" rel="noopener">${skill.isLocal ? "Local file" : "Repository"}${ICON_LINK}</a>
    </div>
  </article>`,
    { base: "../" },
  );
  fs.writeFileSync(path.join(skillsDir, `${skill.slug}.html`), detailHtml);
}

// Usage page
const byAgent = Object.entries(usage.byAgent);
const topUsed = Object.entries(usage.bySkill)
  .filter(([name]) => skills.some((s) => s.name === name))
  .map(([name, stat]) => ({ skill: skills.find((s) => s.name === name), ...stat }));
const summaryParts = [
  `<strong>${formatNumber(usage.total)}</strong> total uses`,
  ...byAgent.map(([agent, count]) => `${escapeHtml(agent)} ${formatNumber(count)}`),
  `${formatNumber(usage.historyTotal)} historical / ${formatNumber(usage.liveTotal)} live`,
];
const usageRows = topUsed.length
  ? topUsed.map((item, index) => `<tr class="table-row">
        <td class="table-cell rank">${index + 1}</td>
        <td class="table-cell"><a href="skills/${item.skill.slug}.html">${escapeHtml(item.skill.name)}</a></td>
        <td class="table-cell num">${formatNumber(item.count)}</td>
      </tr>`).join("\n")
  : `<tr class="table-row"><td class="table-cell" colspan="3">No skill uses recorded yet.</td></tr>`;
const usageHtml = page(
  "Usage metrics",
  "usage",
  `<div class="page-header">
    <h1 class="h1">Usage</h1>
    <p class="page-sub">Tracked skill uses across installed skills.</p>
  </div>
  <p class="usage-summary">${summaryParts.join(" · ")}</p>
  <div class="table-container">
    <table class="table">
      <caption class="table-caption">Most-used skills</caption>
      <thead>
        <tr class="table-row">
          <th class="table-head" scope="col">#</th>
          <th class="table-head" scope="col">Skill</th>
          <th class="table-head num" scope="col">Uses</th>
        </tr>
      </thead>
      <tbody>
${usageRows}
      </tbody>
    </table>
  </div>
  <p class="muted" style="margin-top:1rem;">New uses are recorded automatically by the Claude Code hooks and the OpenCode plugin.</p>`,
);

fs.writeFileSync(path.join(here, "index.html"), hubHtml);
fs.writeFileSync(path.join(here, "skills.html"), skillsHtml);
fs.writeFileSync(path.join(here, "usage.html"), usageHtml);

const missingSummaries = skills.filter((s) => !s.curated).map((s) => s.library ? `${s.library}::${s.name}` : s.name);
console.log(`Wrote index.html, skills.html, usage.html and ${skills.length} skill detail pages`);
console.log(`Skills: ${skills.length} · installed: ${installedCount} · local: ${localCount} · libraries: ${libraries.length} · use cases: ${categories.length}`);
console.log(`Usage: ${usage.total} (${usage.historyTotal} historical, ${usage.liveTotal} live)`);
if (missingSummaries.length) console.log(`Auto-summarized (${missingSummaries.length}): ${missingSummaries.join(", ")}`);

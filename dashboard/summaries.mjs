// Curated, concise English summaries + differentiators for installed skills.
// Format: { summary, standout? }. "standout" is set when similar skills exist.
export const SUMMARIES = {
  "pr-change-projection": {
    summary: "Builds a project-specific Projections view showing what a complex PR changes before it merges.",
    standout: "Review-time projection step that pairs with the Projections CLI; no other skill creates change projections.",
  },

  // Design
  "openui": {
    summary: "Sets up or builds OpenUI apps and agents whose model replies render as live interfaces.",
    standout: "Only skill here for OpenUI Lang, Gateway, chat UIs and generative UI dashboards.",
  },
  "transitions-dev": {
    summary: "Implements production-ready CSS transitions for common web UI interactions.",
    standout: "Adds 66+ specific transitions; transitions-ds handles design systems and transitions-polish tunes existing motion.",
  },
  "transitions-ds": {
    summary: "Adds motion states and tokens to design-system components, including Radix and shadcn.",
    standout: "Component-library focus; transitions-dev covers individual transitions.",
  },
  "transitions-polish": {
    summary: "Audits and tunes existing animations against the transitions.dev motion-token scale.",
    standout: "Refines motion you already have; transitions-dev adds new animations.",
  },
  "transitions-ui-generation": {
    summary: "Makes UI, text or images look like an AI agent is generating or scanning them.",
    standout: "Specialized reveal/generation effects rather than general transitions.",
  },
  "frontend-design": {
    summary: "Guidance for distinctive, intentional visual design when building or reshaping UI.",
    standout: "Design direction and typography advice; transitions/threejs skills implement effects.",
  },
  "desktop-app-ui-design": {
    summary: "Designs macOS Settings panes, sidebars, rows and shortcuts with a native feel.",
    standout: "macOS-native app chrome; frontend-design is general web UI.",
  },
  "web-artifacts-builder": {
    summary: "Builds complex multi-component HTML artifacts with React, Tailwind and shadcn/ui.",
    standout: "Artifact-oriented app scaffolding; template-skill is only a placeholder.",
  },
  "theme-factory": {
    summary: "Applies or generates visual themes for slides, docs, reports and HTML pages.",
    standout: "Generic artifact theming; brand-guidelines is Anthropic-specific.",
  },
  "brand-guidelines": {
    summary: "Applies Anthropic's official colors and typography to artifacts.",
    standout: "Single-brand styling only.",
  },
  "canvas-design": {
    summary: "Creates visual art, posters and static designs as PNG or PDF documents.",
    standout: "Static design output; algorithmic-art is code-generated art.",
  },
  "algorithmic-art": {
    summary: "Creates generative art with p5.js using seeded randomness and parameter exploration.",
    standout: "Code-driven generative art; canvas-design covers general visual design.",
  },
  "kill-ai-slop": {
    summary: "Finds and removes generic AI-made visual and copy patterns from web projects.",
    standout: "Cleanup/audit pass for AI-looking UI and text.",
  },
  "design-an-interface": {
    summary: "Generates several radically different interface designs using parallel subagents.",
    standout: "Explores alternatives; prototype builds one throwaway prototype.",
  },
  "prototype": {
    summary: "Builds a throwaway prototype to validate a state model or UI idea.",
    standout: "One quick prototype; design-an-interface compares multiple directions.",
  },
  "threejs-animation": {
    summary: "Animates three.js scenes with keyframes, skeletal/morph animation and clip blending.",
    standout: "Animation only; pair with threejs-fundamentals for scene setup.",
  },
  "threejs-asset-pipeline": {
    summary: "Compresses and validates glTF assets with Draco, meshopt, KTX2, WebP/AVIF and gltfjsx.",
    standout: "Asset optimization; not scene authoring.",
  },
  "threejs-fundamentals": {
    summary: "Sets up a three.js scene, camera, renderer, render loop and resize handling.",
    standout: "Core scene baseline for the other threejs-* skills.",
  },
  "threejs-geometry": {
    summary: "Creates and shapes three.js geometry, buffers, instancing, batching and point clouds.",
    standout: "Geometry construction; threejs-materials styles surfaces.",
  },
  "threejs-interaction": {
    summary: "Adds three.js picking, camera controls, transform gizmos, drag and selection.",
    standout: "Input/interaction layer for WebGL and WebGPU.",
  },
  "threejs-lighting": {
    summary: "Adds and tunes three.js lights, shadows, HDR environments and light probes.",
    standout: "Lighting only; threejs-materials covers material response.",
  },
  "threejs-loaders": {
    summary: "Loads glTF, Draco/meshopt/KTX2, textures and HDR/EXR, with caching and disposal.",
    standout: "Runtime asset loading; threejs-asset-pipeline shrinks the files.",
  },
  "threejs-materials": {
    summary: "Chooses and configures three.js materials, blending, stencil and TSL node materials.",
    standout: "Surface appearance; threejs-lighting sets the light sources.",
  },
  "threejs-performance": {
    summary: "Measures and optimizes three.js FPS, draw calls, batching, shadows and GPU cost.",
    standout: "Profiling and optimization pass for Three.js scenes.",
  },
  "threejs-postprocessing": {
    summary: "Adds three.js post-processing passes such as bloom, depth of field and custom effects.",
    standout: "Screen-space effect chain; threejs-shaders writes custom shaders.",
  },
  "threejs-react-three-fiber": {
    summary: "Builds three.js scenes with React Three Fiber and drei, including hooks and events.",
    standout: "React integration; plain threejs-* skills cover vanilla setups.",
  },
  "threejs-shaders": {
    summary: "Writes custom GLSL or TSL shaders, uniforms, varyings and shader chunks.",
    standout: "Low-level shader work; threejs-postprocessing composes effects.",
  },
  "threejs-textures": {
    summary: "Loads and configures three.js textures, color spaces, UVs and render targets.",
    standout: "Texture data and mapping; threejs-materials applies them.",
  },

  // Video
  "cinetic": {
    summary: "Directs and animates films with the Cinetic Remotion kit for existing React/Remotion projects.",
    standout: "Remotion/React code-film path; cinetic-studio directs launch films more broadly.",
  },
  "cinetic-studio": {
    summary: "Directs launch films, motion graphics, kinetic type and product demos from a prompt.",
    standout: "End-to-end cinematic studio direction; cinetic is for existing Remotion projects.",
  },
  "ffmpeg-skill": {
    summary: "Edits video and audio with checked FFmpeg commands: cut, resize, captions, loudness and more.",
    standout: "Practical local FFmpeg edits; cinetic and rea-video are creative/directing skills.",
  },
  "watch": {
    summary: "Downloads a video, extracts frames and transcript, and answers questions about it.",
    standout: "Content watching/summarizing; rea-video reverse-engineers how a video was made.",
  },
  "rea-video": {
    summary: "Reverse-engineers how a reference video was made shot by shot, with evidence and remake options.",
    standout: "Production forensics (real vs AI, overlays, sound); watch only summarizes content.",
  },
  "still-to-film": {
    summary: "Turns still images into a cinematic 2.5D film with real camera moves and depth.",
    standout: "Animates stills into film; shot-director plans shots for live/AI production.",
  },
  "shot-director": {
    summary: "Plans, writes and reviews shots and AI video prompts with executable camera direction.",
    standout: "Pre-production/camera planning; cinetic executes the film.",
  },
  "slack-gif-creator": {
    summary: "Creates optimized animated GIFs for Slack with size constraints and animation concepts.",
    standout: "GIF-specific utility; no other skill targets Slack dimensions.",
  },

  // Code
  "code-review": {
    summary: "Reviews branch changes along Standards and Spec axes using parallel subagents.",
    standout: "Dual-axis review against repo standards and the originating spec; china-code-review runs OCR's own pipeline.",
  },
  "china-code-review": {
    summary: "Runs Alibaba Open Code Review's native pipeline with its own configured model provider.",
    standout: "Deterministic rules + line-level findings via the ocr CLI; use delegate mode without separate credentials.",
  },
  "china-code-review-delegate": {
    summary: "Runs the same Open Code Review pipeline using the host agent's model instead of separate credentials.",
    standout: "No extra API key; same engine as china-code-review with different model ownership.",
  },
  "github-pr-review-posting": {
    summary: "Posts, replies to and fixes GitHub PR review comments and numbered findings.",
    standout: "GitHub PR interaction workflow; code-review and china-code-review find issues, this posts/resolves them.",
  },
  "git-workflow": {
    summary: "Handles branches, commits, PRs, merge ordering, GitHub Actions issues and attribution cleanup.",
    standout: "Broad git/GitHub operations; resolving-merge-conflicts is conflict-only.",
  },
  "resolving-merge-conflicts": {
    summary: "Resolves in-progress git merge or rebase conflicts carefully.",
    standout: "Conflict-only specialist; git-workflow covers the wider git flow.",
  },
  "diagnosing-bugs": {
    summary: "Runs a diagnosis loop for hard bugs, exceptions and performance regressions.",
    standout: "Investigation loop for failures; code-review reviews planned changes.",
  },
  "minimal-code-diff": {
    summary: "Keeps code changes minimal by trimming comments, helpers, wrappers and unused fields.",
    standout: "Diff hygiene constraint; not a review workflow.",
  },
  "ci-speed-tuning": {
    summary: "Speeds up slow CI or Go test runs by measuring steps and fixing the largest cost.",
    standout: "CI/Go test performance; business-logic-tests focuses on test design.",
  },
  "go-conventions": {
    summary: "Applies Go conventions for errors, JSON, pgx/SQLSTATE, Go versions, OTel and test paths.",
    standout: "Go-specific correctness and style reference.",
  },
  "post-deploy-verification": {
    summary: "Answers whether a production deploy or migration is safe using checked vs unconfirmed evidence.",
    standout: "Evidence discipline for post-deploy checks; secret-exposure-response handles leaks.",
  },
  "secret-exposure-response": {
    summary: "Responds to a leaked token, password or env dump without repeating the secret.",
    standout: "Containment and rotation guidance for secret leaks.",
  },
  "repo-consolidation-discussion": {
    summary: "Helps decide how to merge or move one repo into another, including history migration.",
    standout: "One-off architecture/repo-layout decision aid; local generated skill.",
  },

  // Bugs / Specular
  "bug-classification": {
    summary: "Rates Specular bug findings by severity and likelihood and writes a findings summary.",
    standout: "Reporting phase of the Specular pipeline; use after bug-confirmation.",
  },
  "bug-confirmation": {
    summary: "Validates and reproduces a model-checking bug in the real system.",
    standout: "Confirms TLA+ counterexamples are real; works with bug-classification.",
  },
  "byom": {
    summary: "Runs Specular from a user-provided TLA+ model or partial artifacts.",
    standout: "Bring-your-own-model entry; code-analysis starts the full pipeline from scratch.",
  },
  "code-analysis": {
    summary: "Analyzes concurrent or distributed code to decide what to model in TLA+.",
    standout: "Specular code archaeology phase; feeds spec-generation.",
  },
  "harness-generation": {
    summary: "Instruments code and tests to emit NDJSON traces for TLA+ trace validation.",
    standout: "Trace harness phase; specular-lite skips trace validation.",
  },
  "incremental-modeling": {
    summary: "Updates and re-verifies an existing Specular TLA+ suite for a new code revision.",
    standout: "Evolution path for existing specs; code-analysis starts over.",
  },
  "spec-generation": {
    summary: "Turns a modeling brief into TLA+ specs, model-checking configs and trace mappings.",
    standout: "Spec authoring phase of Specular.",
  },
  "specular-lite": {
    summary: "Finds concurrency or distributed bugs with single-agent TLA+ modeling, checking and reproduction.",
    standout: "Lightweight single-agent Specular path; the other specular skills form the full pipeline.",
  },
  "tla-checking-workflow": {
    summary: "Runs TLC model checking and analyzes invariant counterexamples.",
    standout: "Model-checking sub-workflow; tla-trace-workflow validates real traces.",
  },
  "tla-trace-workflow": {
    summary: "Validates real execution traces against a TLA+ spec and diagnoses mismatches.",
    standout: "Trace validation sub-workflow; tla-checking-workflow checks the model itself.",
  },
  "validation-workflow": {
    summary: "Orchestrates Specular's verification loop between trace validation and model checking.",
    standout: "Full verification orchestration; specular-lite is the simpler path.",
  },
  "writing-modeling-guidance": {
    summary: "Writes target-specific modeling guidance and scenario hypotheses for Specular.",
    standout: "Setup/guidance authoring for a new target system.",
  },

  // Testing
  "tui-test": {
    summary: "Controls, tests and records terminal apps through a CLI or language APIs.",
    standout: "TUI/terminal testing; webapp-testing targets browser apps.",
  },
  "webapp-testing": {
    summary: "Tests local web apps with Playwright, screenshots and browser console checks.",
    standout: "Browser E2E toolkit; browser-ui-testing is a lighter Chrome/Wails workflow.",
  },
  "browser-ui-testing": {
    summary: "Drives Chrome pages and Wails UI for functional checks and design critique screenshots.",
    standout: "Wails/Chrome UI checks; webapp-testing is broader Playwright automation.",
  },
  "tdd": {
    summary: "Builds features and fixes test-first with red-green-refactor discipline.",
    standout: "Test-first workflow; business-logic-tests covers what to test.",
  },
  "business-logic-tests": {
    summary: "Writes, reviews and trims Go/Elixir business-rule tests and proves they fail without the guard.",
    standout: "Business-rule test quality; tdd is the workflow.",
  },
  "web-perf": {
    summary: "Audits and improves site loading, Core Web Vitals and Lighthouse scores.",
    standout: "Web performance measurement; benchmark-on-target-hardware measures local hardware speed.",
  },
  "benchmark-on-target-hardware": {
    summary: "Measures disk and CPU limits on the target machine before choosing speed-dependent settings.",
    standout: "Hardware benchmarking; web-perf measures browser and network performance.",
  },
  "unbrowse": {
    summary: "Lets agents read and act on websites through the local Unbrowse node/API instead of a browser.",
    standout: "Browserless website access; webapp-testing and browser-ui-testing control real browsers.",
  },

  // Cloud
  "agents-sdk": {
    summary: "Builds Cloudflare Agents SDK applications and agents.",
    standout: "Cloudflare agent framework; openui and claude-api are UI/model layers.",
  },
  "basin": {
    summary: "Builds Cloudflare Basin analytics pipelines, catalogs and SQL over R2 Iceberg tables.",
    standout: "Cloudflare analytics stack; k2 is durable logs.",
  },
  "cf-cli": {
    summary: "Uses Cloudflare's cf CLI for API/Worker projects, DNS, D1, KV and R2.",
    standout: "New cf CLI; wrangler covers Wrangler workflows.",
  },
  "cloudflare": {
    summary: "Discovers and chooses Cloudflare products and relevant Cloudflare skills.",
    standout: "Router/overview skill for the Cloudflare suite.",
  },
  "cloudflare-app-bootstrap": {
    summary: "Connects bindings, secrets and seed data to get a Workers app running locally.",
    standout: "Local app onboarding; cloudflare and frameworks-on-cloudflare choose/build the stack.",
  },
  "cloudflare-email-service": {
    summary: "Implements Cloudflare Email Sending and Email Routing.",
    standout: "Email-specific Cloudflare skill.",
  },
  "cloudflare-one": {
    summary: "Designs, configures and troubleshoots Cloudflare One Zero Trust/SASE.",
    standout: "Zero Trust configuration; cloudflare-one-migrations plans migrations to it.",
  },
  "cloudflare-one-migrations": {
    summary: "Plans migrations from VPN, SWG or SASE platforms to Cloudflare One.",
    standout: "Migration planning counterpart to cloudflare-one.",
  },
  "domain-move-cutover": {
    summary: "Safely moves a site, DNS zone or cache rules to a new domain and retires the old one.",
    standout: "Domain migration playbook; local generated skill.",
  },
  "durable-objects": {
    summary: "Builds, debugs and reviews Cloudflare Durable Objects state and coordination.",
    standout: "Durable Objects runtime; agents-sdk builds agents on them.",
  },
  "frameworks-on-cloudflare": {
    summary: "Builds and migrates Astro, SvelteKit, React Router, Nuxt, Hono and SPAs on Workers.",
    standout: "Framework deployment guides; nextjs-on-cloudflare covers Next.js/vinext.",
  },
  "gateway-workers": {
    summary: "Builds Workers invoked by Cloudflare Gateway HTTP Forward policies.",
    standout: "Gateway-specific Workers integration.",
  },
  "k2": {
    summary: "Builds and troubleshoots Cloudflare K2/K2 Streams durable logs.",
    standout: "Durable log streams; basin is analytics and SQL on R2.",
  },
  "nextjs-cache-failures": {
    summary: "Prevents Next.js unstable_cache and fetch caching from caching failed responses.",
    standout: "Caching-failure rule; nextjs-on-cloudflare handles deployment.",
  },
  "nextjs-on-cloudflare": {
    summary: "Runs and migrates Next.js apps on Cloudflare Workers with vinext.",
    standout: "Next.js deployment; frameworks-on-cloudflare covers other frameworks.",
  },
  "sandbox-migrate-to-next": {
    summary: "Migrates Cloudflare Sandbox apps from the stable SDK to the @next preview.",
    standout: "Version migration path; sandbox-stable/next are usage guides.",
  },
  "sandbox-next": {
    summary: "Builds Cloudflare Sandbox apps on the @next preview SDK.",
    standout: "Preview SDK; sandbox-stable is the stable release.",
  },
  "sandbox-stable": {
    summary: "Builds Cloudflare Sandbox apps on the stable @cloudflare/sandbox package.",
    standout: "Stable SDK; sandbox-next is preview.",
  },
  "turnstile-spin": {
    summary: "Sets up or repairs Cloudflare Turnstile bot verification with server-side Siteverify.",
    standout: "Turnstile-specific verification setup.",
  },
  "workers-best-practices": {
    summary: "Reviews and guides production Cloudflare Workers best practices.",
    standout: "Policy/guidance; workers-development runs and debugs locally.",
  },
  "workers-development": {
    summary: "Runs, inspects and debugs Workers locally with cf/wrangler/Vite and Local Explorer.",
    standout: "Local dev loop; workers-profiling targets deployed performance.",
  },
  "workers-profiling": {
    summary: "Profiles CPU and memory in deployed Workers and Durable Objects.",
    standout: "Production profiling; workers-development is local debugging.",
  },
  "wrangler": {
    summary: "Runs and troubleshoots Wrangler CLI commands in Wrangler projects.",
    standout: "Wrangler CLI; cf-cli is the newer Cloudflare CLI alternative.",
  },
  "argocd": {
    summary: "Reads pod logs, lists apps and refreshes Argo CD applications.",
    standout: "Company Argo CD helper for dev/prod instances; local custom skill.",
  },
  "infisical": {
    summary: "Uses the Infisical CLI, KMS and OIDC login for secrets.",
    standout: "Secrets-management helper; local skill.",
  },

  // AI & agent tooling
  "claude-api": {
    summary: "Reference for Claude API/SDK models, pricing, params, tools, MCP and caching.",
    standout: "Anthropic API reference; mcp-builder is for building MCP servers.",
  },
  "mcp-builder": {
    summary: "Guides building high-quality MCP servers in TypeScript or Python.",
    standout: "MCP server authoring; claude-api covers Claude API usage.",
  },
  "claude-to-deerflow": {
    summary: "Sends research/analysis tasks to a local DeerFlow agent platform via its HTTP API.",
    standout: "Delegates to DeerFlow; research and deep-research do investigation in-session.",
  },
  "skill-creator": {
    summary: "Creates, edits, optimizes and evaluates agent skills.",
    standout: "Skill authoring tooling; writing-great-skills is a style reference.",
  },
  "writing-great-skills": {
    summary: "Reference for writing predictable, well-structured skills.",
    standout: "Skill-quality guidance; skill-creator includes creation tooling.",
  },
  "find-skills": {
    summary: "Helps discover and install agent skills.",
    standout: "Discovery/install helper.",
  },
  "setup-matt-pocock-skills": {
    summary: "Configures a repo for Matt Pocock's engineering skills: tracker, labels and docs.",
    standout: "One-time setup for the mattpocock suite.",
  },
  "template-skill": {
    summary: "Placeholder template showing the skill file scaffold.",
    standout: "Not a real capability; template only.",
  },

  // Workflow
  "ask-matt": {
    summary: "Routes to the right skill or workflow for a situation.",
    standout: "Meta-router over installed skills.",
  },
  "ask-questions-at-the-end": {
    summary: "Holds run questions and asks them all at the end with context and recommendations.",
    standout: "Interaction discipline for held questions.",
  },
  "ambition": {
    summary: "Lifts a task toward a more ambitious version along altitude, depth or range.",
    standout: "Meta-skill; ambition-altitude/depth/range are specific dials.",
  },
  "ambition-altitude": {
    summary: "Climbs from the task to the outcome behind it.",
    standout: "Ambition variant focused on outcome/altitude.",
  },
  "ambition-depth": {
    summary: "Pushes work to a top-expert standard with outside judgment.",
    standout: "Ambition variant focused on quality/depth.",
  },
  "ambition-range": {
    summary: "Borrows methods from other fields to improve an approach.",
    standout: "Ambition variant focused on cross-domain range.",
  },
  "combine-dont-choose": {
    summary: "Defaults to combining two approaches (priority + fallback) instead of choosing.",
    standout: "Decision heuristic for A-or-B choices.",
  },
  "grill-me": {
    summary: "Runs a relentless interview to sharpen a plan or design.",
    standout: "Interview only; grill-with-docs also creates ADRs/glossary.",
  },
  "grill-with-docs": {
    summary: "Grills a plan and writes ADRs/glossary docs as decisions land.",
    standout: "Grilling plus documentation output.",
  },
  "grilling": {
    summary: "Stress-tests a plan, decision or idea through pointed questions.",
    standout: "Generic grilling skill; grill-me/grill-with-docs are narrower variants.",
  },
  "handoff": {
    summary: "Compacts the current conversation into a handoff document for another agent.",
    standout: "Writes a handoff doc; claude-handoff launches a fresh background agent.",
  },
  "claude-handoff": {
    summary: "Hands the conversation to a fresh background agent that continues immediately.",
    standout: "Background-agent handoff; handoff writes a document instead.",
  },
  "implement": {
    summary: "Implements work from a spec or ticket set.",
    standout: "Execution phase after to-spec/to-tickets.",
  },
  "wayfinder": {
    summary: "Plans large multi-session work as decision tickets on an issue tracker.",
    standout: "Large-scale map; to-tickets breaks a plan into implementation tickets.",
  },
  "triage": {
    summary: "Moves issues/PRs through triage roles and writes agent-ready briefs.",
    standout: "Issue/PR triage state machine.",
  },
  "to-spec": {
    summary: "Turns the current conversation into a spec published to the issue tracker.",
    standout: "Synthesis without interview; to-tickets breaks it down next.",
  },
  "to-tickets": {
    summary: "Breaks a plan, spec or conversation into tracer-bullet tickets with blocking edges.",
    standout: "Ticket breakdown; wayfinder plans multi-session maps.",
  },
  "codebase-design": {
    summary: "Shared vocabulary for designing deep modules and cleaner interfaces.",
    standout: "Module design language; domain-modeling focuses on domain terms.",
  },
  "domain-modeling": {
    summary: "Builds and sharpens a project's domain model and ubiquitous language.",
    standout: "Domain vocabulary and ADRs; codebase-design focuses on module boundaries.",
  },
  "improve-codebase-architecture": {
    summary: "Scans a codebase for deepening opportunities and grills the chosen one.",
    standout: "Architecture review with HTML report; codebase-design is the vocabulary.",
  },
  "subagent-feature-delegation": {
    summary: "Delegates builds, PR fixes and reviews to subagents and waits on CI/checks.",
    standout: "Subagent orchestration and CI waiting.",
  },
  "jira-ticket-writing": {
    summary: "Writes, trims, updates or rescopes Jira/PLAT tickets, including from a PR.",
    standout: "Jira-specific ticket writing.",
  },
  "github-project-backlog": {
    summary: "Tracks a backlog in GitHub Projects or issues.",
    standout: "GitHub backlog tracking; jira-ticket-writing is Jira-specific.",
  },

  // Career
  "job-application-assistant": {
    summary: "Evaluates job postings, tailors CVs/cover letters and prepares for interviews.",
    standout: "End-to-end application workflow; scrape finds postings and upskill finds gaps.",
  },
  "scrape": {
    summary: "Finds and deduplicates new job postings via portal CLIs or web search.",
    standout: "Job discovery; job-application-assistant evaluates and applies.",
  },
  "upskill": {
    summary: "Compares tracked jobs with the candidate profile and builds a learning plan.",
    standout: "Skill-gap planning for tracked postings.",
  },

  // LinkedIn
  "linkedin-comment-drafter": {
    summary: "Drafts 1-3 LinkedIn comments or reposts from a post URL and publishes with approval.",
    standout: "Top-level comments/reposts; reply-handler covers comment threads.",
  },
  "linkedin-content-planner": {
    summary: "Builds a 7-day LinkedIn content plan with pillars, hooks, CTAs and cadence.",
    standout: "Planning; post-writer drafts individual posts.",
  },
  "linkedin-employee-advocacy": {
    summary: "Runs a team LinkedIn employee-advocacy program with governance and ROI.",
    standout: "Team program playbook; content-planner is one person's calendar.",
  },
  "linkedin-engager-analytics": {
    summary: "Pulls post likers/commenters via Apify and segments them by ICP fit.",
    standout: "Audience analytics; thread-monitor tracks replies to your comments.",
  },
  "linkedin-hook-extractor": {
    summary: "Reverse-engineers the hook formula from a viral LinkedIn post URL.",
    standout: "Analyzes competitors' hooks; post-writer writes original posts.",
  },
  "linkedin-humanizer": {
    summary: "Audits and rewrites LinkedIn copy to remove AI tells, with rubric modes.",
    standout: "Editing/audit tool; post-writer drafts from scratch.",
  },
  "linkedin-interviewer": {
    summary: "Interviews the user to build a reusable Story Bank for LinkedIn posts.",
    standout: "Raw-material collection; post-writer turns material into posts.",
  },
  "linkedin-post-writer": {
    summary: "Drafts LinkedIn posts from a topic or transcript using 20 hook formulas.",
    standout: "Main drafting skill; repurposer adapts existing content.",
  },
  "linkedin-profile-optimizer": {
    summary: "Audits and rewrites a LinkedIn profile for inbound leads.",
    standout: "Profile-only optimization.",
  },
  "linkedin-reply-handler": {
    summary: "Replies to one LinkedIn comment or sweeps a whole thread in a batch.",
    standout: "Comment replies; comment-drafter handles top-level comments.",
  },
  "linkedin-repurposer": {
    summary: "Rebuilds a tweet, thread, video, blog or newsletter into a native LinkedIn post.",
    standout: "Repurposes existing content; post-writer starts from a topic.",
  },
  "linkedin-thread-monitor": {
    summary: "Tracks which LinkedIn comments got author replies and flags follow-ups.",
    standout: "Thread follow-up monitoring; engager-analytics analyzes likers.",
  },
  "hand-raisers": {
    summary: "Finds public Reddit/forum asks for what you sell and drafts helpful replies.",
    standout: "Outbound lead discovery; LinkedIn skills focus on posting and content.",
  },

  // Writing
  "research": {
    summary: "Investigates a question against primary sources and writes a Markdown research file.",
    standout: "Source-based research; teach explains concepts instead.",
  },
  "doc-coauthoring": {
    summary: "Guides structured co-authoring of docs, proposals and specs.",
    standout: "Document process workflow; docs connector creates shareable docs.",
  },
  "edit-article": {
    summary: "Restructures and tightens articles for clarity and flow.",
    standout: "Prose editing only.",
  },
  "internal-comms": {
    summary: "Writes internal status updates, newsletters, FAQs and incident reports.",
    standout: "Internal communication formats.",
  },
  "teach": {
    summary: "Teaches a new skill or concept within the workspace.",
    standout: "Learning-oriented explanation; research gathers findings.",
  },
  "stakeholder-research-briefing": {
    summary: "Turns research into a spoken briefing script for a CTO decision.",
    standout: "Stakeholder briefing format for research; local generated skill.",
  },
  "chase-referenced-context": {
    summary: "Finds and verifies cited Slack, Jira or GitHub references before answering.",
    standout: "Verification of cited context; research is broader investigation.",
  },
  "discernment-nudge": {
    summary: "Adds a short check-in on important factual claims or recommendations.",
    standout: "Answer-quality nudge; not a task skill.",
  },
  "academy-guide": {
    summary: "Recommends Claude Academy courses and tutorials for Claude usage questions.",
    standout: "Learning-resource lookup for Claude products.",
  },

  // Documents
  "docx": {
    summary: "Creates, reads and edits Word .docx files and templates.",
    standout: "Word format; pdf, pptx and xlsx cover other office files.",
  },
  "pdf": {
    summary: "Reads, extracts, merges, splits, rotates, fills and processes PDFs.",
    standout: "PDF-specific operations.",
  },
  "pptx": {
    summary: "Creates and edits PowerPoint decks and templates.",
    standout: "Slide-deck format; theme-factory styles artifacts.",
  },
  "xlsx": {
    summary: "Creates, reads and edits Excel/spreadsheet files and formulas.",
    standout: "Spreadsheet format.",
  },
  "database-access": {
    summary: "Queries DBX/Metabase databases and answers table or endpoint ownership questions.",
    standout: "Read-only DB exploration; local company-specific helper.",
  },

  // Local
  "free-disk-space": {
    summary: "Audits and reclaims macOS disk space from caches, build artifacts and old worktrees.",
    standout: "Local cleanup utility.",
  },
  "mac-performance-diagnostics": {
    summary: "Diagnoses Mac performance, battery, thermals, disk and memory issues.",
    standout: "Mac health diagnostics; free-disk-space handles storage cleanup.",
  },
  "kero": {
    summary: "Drives terminal sessions and panes in Kero, including remote machines and parallel agents.",
    standout: "Kero terminal orchestration.",
  },
};

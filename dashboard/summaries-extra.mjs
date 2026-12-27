// Curated summaries for skills that come from installed plugin libraries and synced built-ins.
export const EXTRA_SUMMARIES = {
  "reverse-engineer-anything": {
    summary: "Reverse-engineers native, managed, Electron, packaged, firmware and browser targets with REA.",
    standout: "Deep binary/runtime reverse engineering; diagnosing-bugs is source-level debugging.",
  },

  // Superpowers
  "Superpowers::brainstorming": {
    summary: "Runs a structured brainstorming pass before any creative or new feature work.",
    standout: "Superpowers' required pre-work ritual; no direct equivalent in other libraries.",
  },
  "Superpowers::diagnosing-superpowers": {
    summary: "Diagnoses why a Superpowers session went wrong: missed skills, ignored plans or repeated work.",
    standout: "Meta-debugging for the Superpowers workflow itself.",
  },
  "Superpowers::dispatching-parallel-agents": {
    summary: "Splits two or more independent tasks across parallel subagents when they share no state.",
    standout: "Superpowers' parallel delegation pattern; compare subagent-feature-delegation.",
  },
  "Superpowers::executing-plans": {
    summary: "Executes an implementation plan inline in the current session as the implementer.",
    standout: "Inline execution path; subagent-driven-development delegates plan steps.",
  },
  "Superpowers::finishing-a-development-branch": {
    summary: "Decides how to merge, keep or discard a finished development branch after tests pass.",
    standout: "Branch integration step; using-git-worktrees handles isolation.",
  },
  "Superpowers::receiving-code-review": {
    summary: "Evaluates code review feedback critically before implementing suggestions.",
    standout: "Review-response discipline; requesting-code-review asks for review.",
  },
  "Superpowers::requesting-code-review": {
    summary: "Requests a code review when a task or major feature is ready.",
    standout: "Structures the review request; receiving-code-review handles feedback.",
  },
  "Superpowers::subagent-driven-development": {
    summary: "Executes an implementation plan task by task using subagents.",
    standout: "Subagent execution path; executing-plans runs inline.",
  },
  "Superpowers::systematic-debugging": {
    summary: "Runs a disciplined root-cause debugging process before proposing fixes.",
    standout: "Generic debugging method; diagnosing-bugs is a similar local loop.",
  },
  "Superpowers::test-driven-development": {
    summary: "Enforces test-first implementation for every feature or bug fix.",
    standout: "Superpowers' strict TDD version; tdd is the similar local skill.",
  },
  "Superpowers::using-git-worktrees": {
    summary: "Creates and uses isolated git worktrees for feature work.",
    standout: "Worktree isolation setup for parallel or risky work.",
  },
  "Superpowers::using-superpowers": {
    summary: "Establishes the Superpowers skill-discovery workflow at the start of a conversation.",
    standout: "Entry-point ritual for the Superpowers library.",
  },
  "Superpowers::verification-before-completion": {
    summary: "Requires running verification commands before claiming work is complete or passing.",
    standout: "Completion gate; post-deploy-verification checks production instead.",
  },
  "Superpowers::writing-plans": {
    summary: "Turns a spec or requirements into a written multi-step implementation plan.",
    standout: "Plan authoring; executing-plans and subagent-driven-development execute it.",
  },
  "Superpowers::writing-skills": {
    summary: "Guides creating, editing and verifying new skills.",
    standout: "Superpowers' skill-authoring guide; compare skill-creator and writing-great-skills.",
  },

  // Claude Built-in / synced
  "Claude Built-in::android-widget-builder": {
    summary: "Builds or fixes Android Home/Lock screen widgets for the Claude app.",
    standout: "Android-native companion to iphone-widget-builder.",
  },
  "Claude Built-in::built-in-browser": {
    summary: "Explains how to use Claude's in-app browser pane and its persistent sign-ins.",
    standout: "Claude desktop in-app browser; chrome-browser is for the Chrome extension.",
  },
  "Claude Built-in::chrome-browser": {
    summary: "Explains how to drive the user's real Chrome through Claude in Chrome.",
    standout: "External Chrome extension; built-in-browser covers the desktop pane.",
  },
  "Claude Built-in::computer-use": {
    summary: "Explains how to control the user's desktop apps through computer-use tools.",
    standout: "Desktop-control rules and tool loading; distinct from browser skills.",
  },
  "Claude Built-in::deep-research": {
    summary: "Runs multi-source research and synthesizes a narrative report using research subagents.",
    standout: "Research subagent orchestration; research writes a local Markdown file.",
  },
  "Claude Built-in::docs": {
    summary: "Creates and edits shareable Claude docs, loading the connector guide first.",
    standout: "Claude's native doc artifact; docx/pdf/pptx/xlsx are file-format skills.",
  },
  "Claude Built-in::git-commit-organizer": {
    summary: "Splits uncommitted changes into multiple small, logical commits.",
    standout: "Commit-splitting workflow; git-workflow covers broader git operations.",
  },
  "Claude Built-in::google-workspace": {
    summary: "Creates and edits Google Docs, Sheets and Slides through the Google Workspace connector.",
    standout: "Google Drive connector; docs is Claude's native doc format.",
  },
  "Claude Built-in::import-memory": {
    summary: "Imports a memory export from another AI assistant into Claude's memory.",
    standout: "One-time memory migration helper.",
  },
  "Claude Built-in::iphone-widget-builder": {
    summary: "Builds or fixes iPhone/iPad Home or Lock Screen widgets for the Claude app.",
    standout: "iOS widget counterpart to android-widget-builder.",
  },
  "Claude Built-in::mochi-cards": {
    summary: "Turns study material into Mochi flashcards written as markdown files.",
    standout: "Spaced-repetition card generation.",
  },
  "Claude Built-in::morning": {
    summary: "Renders the user's morning brief as a styled HTML artifact or recurring task.",
    standout: "Personal brief workflow; only skill for the morning brief.",
  },

  // Ponytail
  "Ponytail::ponytail": {
    summary: "Pushes toward the simplest, shortest working solution with minimal code.",
    standout: "Persistent minimalism mode; ponytail-audit and ponytail-review enforce it.",
  },
  "Ponytail::ponytail-audit": {
    summary: "Audits the whole repo for over-engineering and things to delete.",
    standout: "Whole-repo audit; ponytail-review checks only the diff.",
  },
  "Ponytail::ponytail-debt": {
    summary: "Harvests deliberate ponytail shortcut comments into a debt ledger.",
    standout: "Debt tracking for deferred shortcuts.",
  },
  "Ponytail::ponytail-gain": {
    summary: "Shows Ponytail's measured impact scoreboard: less code, cost and speed gains.",
    standout: "Metrics view for the Ponytail workflow.",
  },
  "Ponytail::ponytail-help": {
    summary: "Displays a quick reference for all Ponytail modes, skills and commands.",
    standout: "Help card; no code changes.",
  },
  "Ponytail::ponytail-review": {
    summary: "Reviews a diff exclusively for over-engineering and deletion opportunities.",
    standout: "Over-engineering-focused review; ponytail-audit scans the whole repo.",
  },

  // Vibe Wise and AutoHarness
  "Vibe Wise::learn": {
    summary: "Turns development into learning-first mode where the user leads design and Claude explains concepts.",
    standout: "Learning-first workflow; AutoHarness learn distills reusable lessons.",
  },
  "Vibe Wise::reset": {
    summary: "Backs up learning notes and restarts project onboarding after confirmation.",
    standout: "Reset helper for Vibe Wise; does not reset application code.",
  },
  "learn": {
    summary: "Saves or distills lessons from the current session into reusable guidance.",
    standout: "Lesson capture from the AutoHarness plugin.",
  },

  // Cloudflare extra
  "Cloudflare::sandbox-sdk": {
    summary: "Builds sandboxed cloud code-execution apps with the Cloudflare Sandbox SDK.",
    standout: "General Sandbox SDK guide; sandbox-stable/next and sandbox-migrate-to-next cover version-specific setup.",
  },

  // EGM
  "EGM::egm": {
    summary: "Starts or resumes an Elephant-Goldfish Model design workflow for the task.",
    standout: "Entry point for the EGM library; egm-lite is the shorter protocol.",
  },
  "EGM::egm-bootstrap": {
    summary: "Bootstraps README.md files across a repository subtree.",
    standout: "Repository documentation bootstrap.",
  },
  "EGM::egm-brainstorm": {
    summary: "Interactive ideation that turns half-formed ideas into concepts.",
    standout: "EGM ideation phase; egm-draft documents the result.",
  },
  "EGM::egm-draft": {
    summary: "Drafts a design document section by section from a concepts brief.",
    standout: "EGM drafting phase; egm-review critiques the draft.",
  },
  "EGM::egm-drift-report": {
    summary: "Checks design documents against code for drift and produces an action list.",
    standout: "Doc/code consistency check.",
  },
  "EGM::egm-in-chat": {
    summary: "Runs a lightweight document-first EGM brainstorm or proposal review inside chat.",
    standout: "Chat-only EGM variant; egm is the full workflow.",
  },
  "EGM::egm-lite": {
    summary: "Runs a short five-step EGM protocol for small, rapid changes.",
    standout: "Lightweight EGM path; egm and egm-review-loop are heavier.",
  },
  "EGM::egm-resolve": {
    summary: "Applies fixes from concurrent reviewer deficiency reports into the design.",
    standout: "Resolution phase after egm-review.",
  },
  "EGM::egm-review": {
    summary: "Orchestrates the EGM Goldfish adversarial design-review protocol.",
    standout: "Adversarial review orchestrator; egm-review-loop adds multi-agent looping.",
  },
  "EGM::egm-review-loop": {
    summary: "Runs an automated multi-agent adversarial review loop.",
    standout: "Looped multi-agent EGM review; egm-review is the single pass.",
  },

  // Slack
  "Slack::block-kit": {
    summary: "Builds and validates Slack Block Kit layouts for messages, modals and Home tabs.",
    standout: "Slack UI layout skill; slack-messaging writes the copy.",
  },
  "Slack::create-slack-app": {
    summary: "Scaffolds a new Slack app or agent from scratch.",
    standout: "Creation step; deploy-slack-app and test-slack-app cover later steps.",
  },
  "Slack::deploy-slack-app": {
    summary: "Deploys and hosts a Slack app so it keeps running after the local process exits.",
    standout: "Deployment for Slack apps.",
  },
  "Slack::slack-api": {
    summary: "Looks up Slack Web API methods, OAuth scopes and token types.",
    standout: "API reference for Slack platform work.",
  },
  "Slack::slack-cli": {
    summary: "Uses the Slack CLI to create, run and manage Slack apps.",
    standout: "Local CLI operations; deploy-slack-app handles hosting.",
  },
  "Slack::slack-docs": {
    summary: "Answers Slack platform conceptual or how-to questions using docs search.",
    standout: "Documentation lookup; slack-api is method and scope reference.",
  },
  "Slack::slack-messaging": {
    summary: "Drafts, schedules or improves Slack messages and announcements sent via API.",
    standout: "Message copy; block-kit builds structured layouts.",
  },
  "Slack::slack-search": {
    summary: "Searches Slack messages, files, channels and people to gather context.",
    standout: "Workspace search for context.",
  },
  "Slack::test-slack-app": {
    summary: "Tests and smoke-tests a Slack app built with the Slack CLI.",
    standout: "Testing step for Slack apps; deploy-slack-app ships them.",
  },

  // Figma
  "Figma::figma-3d-transforms": {
    summary: "Adds 3D transforms like depth, perspective, tilt and parallax in Figma.",
    standout: "Figma 3D visual effects; figma-use-motion handles animation.",
  },
  "Figma::figma-code-connect": {
    summary: "Creates and maintains Figma Code Connect templates mapping components to code.",
    standout: "Component-code mapping; figma-code-workflows imports code into Figma.",
  },
  "Figma::figma-code-workflows": {
    summary: "Imports local HTML or project files into Figma as editable designs or code layers.",
    standout: "Code-to-Figma import workflow.",
  },
  "Figma::figma-create-new-file": {
    summary: "Creates new Figma Design, FigJam or Slides files.",
    standout: "File creation entry point; other figma-* skills work inside files.",
  },
  "Figma::figma-design-to-code": {
    summary: "Required prerequisite for translating Figma designs into code via the MCP tool.",
    standout: "Design-to-code workflow; figma-code-connect keeps mappings in sync.",
  },
  "Figma::figma-generate-design": {
    summary: "Translates pages or multi-section layouts into editable Figma designs.",
    standout: "Full-page design generation.",
  },
  "Figma::figma-generate-diagram": {
    summary: "Generates diagrams in Figma through the diagram tool.",
    standout: "Diagram generation; figma-generate-design handles UI layouts.",
  },
  "Figma::figma-generate-library": {
    summary: "Builds or updates a design-system library in Figma from a codebase.",
    standout: "Design-system and library generation.",
  },
  "Figma::figma-generative-plugins": {
    summary: "Creates or updates Figma generative plugins.",
    standout: "Plugin authoring inside Figma.",
  },
  "Figma::figma-implement-motion": {
    summary: "Translates Figma motion and animations into production application code.",
    standout: "Motion handoff to code; figma-use-motion animates inside Figma.",
  },
  "Figma::figma-shaders": {
    summary: "Creates or updates shaders in Figma.",
    standout: "Shader authoring inside Figma.",
  },
  "Figma::figma-spec": {
    summary: "Creates, reads, edits, reviews or comments on Figma specs.",
    standout: "Specification workflow for Figma files.",
  },
  "Figma::figma-swiftui": {
    summary: "Translates between SwiftUI and Figma in either direction.",
    standout: "Apple/SwiftUI-specific Figma bridge.",
  },
  "Figma::figma-use": {
    summary: "Required prerequisite for using the main Figma MCP tool.",
    standout: "General Figma MCP access; figma-use-figjam/motion/slides are context variants.",
  },
  "Figma::figma-use-figjam": {
    summary: "Uses the Figma MCP tool in the FigJam context.",
    standout: "FigJam-specific context; figma-use is the general tool.",
  },
  "Figma::figma-use-motion": {
    summary: "Animates Figma nodes with keyframes and motion context through the Figma MCP tool.",
    standout: "Motion inside Figma; figma-implement-motion exports motion to code.",
  },
  "Figma::figma-use-slides": {
    summary: "Uses the Figma MCP tool in the Slides context.",
    standout: "Slides-specific context; figma-use is general.",
  },
  "Figma::generate-project-plan": {
    summary: "Generates a FigJam project-plan board from a PRD and codebase context.",
    standout: "Planning board generation; figma-generate-diagram is generic diagrams.",
  },
  "Figma::video-interaction-mapper": {
    summary: "Analyzes a UI screen recording and maps interaction states into Figma.",
    standout: "Video-to-interaction mapping for Figma.",
  },

  // Postman
  "Postman::ai-readiness": {
    summary: "Assesses or improves how well AI agents can discover, call and recover from API errors.",
    standout: "Agent-readiness review for APIs; api-documentation covers contracts.",
  },
  "Postman::api-discovery": {
    summary: "Finds APIs, owners and Postman resources when integrating a provider.",
    standout: "API discovery and investigation.",
  },
  "Postman::api-documentation": {
    summary: "Creates or improves API contracts and generates docs from collections or OpenAPI.",
    standout: "Documentation/contract authoring.",
  },
  "Postman::api-engineer": {
    summary: "Runs multi-step HTTP API tasks end to end, from contract to implementation and tests.",
    standout: "Broad API engineering orchestrator; api-testing is test-only.",
  },
  "Postman::api-mocking": {
    summary: "Creates mock APIs when the real service is not built or reachable.",
    standout: "Mocking unreachable APIs.",
  },
  "Postman::api-monitoring": {
    summary: "Sets up, runs and diagnoses recurring Postman API monitors.",
    standout: "Scheduled monitoring; api-testing runs live requests on demand.",
  },
  "Postman::api-simulation": {
    summary: "Simulates outbound service calls in code so you can run, test and reproduce fixes.",
    standout: "Service-call simulation for tests.",
  },
  "Postman::api-testing": {
    summary: "Tests endpoints with real HTTP requests, collection assertions and checks.",
    standout: "Direct endpoint testing; api-simulation simulates dependencies.",
  },
  "Postman::application-testing": {
    summary: "Connects Playwright E2E tests to Postman by capturing traffic and generating collections.",
    standout: "Playwright-to-Postman bridge.",
  },
  "Postman::ci-integration": {
    summary: "Adds API tests, linting and AI-readiness gates to CI.",
    standout: "Postman/API CI gates.",
  },
  "Postman::cli-install": {
    summary: "Installs or repairs the Postman CLI when it is missing.",
    standout: "Setup helper for Postman CLI.",
  },
  "Postman::collection-schema-v3": {
    summary: "Writes and debugs local Postman v3 collection, environment and globals files.",
    standout: "Collection file schema reference; variables covers parameterization.",
  },
  "Postman::datasets": {
    summary: "Creates or repairs dataset manifests and test inputs for collections.",
    standout: "Dataset setup for collection runs.",
  },
  "Postman::flows": {
    summary: "Runs, deploys or debugs existing Postman Flows.",
    standout: "Postman Flows runtime; api-engineer covers scripted API work.",
  },
  "Postman::mcp-testing": {
    summary: "Checks, debugs and tests local or remote MCP servers.",
    standout: "MCP-server testing via Postman.",
  },
  "Postman::performance-testing": {
    summary: "Load-tests and benchmarks APIs with concurrent virtual users and thresholds.",
    standout: "Load/performance testing; api-testing is functional.",
  },
  "Postman::postman-mcp-server": {
    summary: "Uses Postman MCP tools to inspect or change workspace resources.",
    standout: "Postman workspace operations; api-discovery finds resources.",
  },
  "Postman::variables": {
    summary: "Parameterizes requests across environments and chains values in scripts.",
    standout: "Variable scoping and chaining.",
  },
  "Postman::webhook-testing": {
    summary: "Writes, debugs and tests code receiving HTTP callbacks or webhooks.",
    standout: "Webhook receiver testing.",
  },
  "Postman::workspaces": {
    summary: "Initializes Postman in a repo and binds it to a workspace.",
    standout: "Repo and workspace setup.",
  },
};

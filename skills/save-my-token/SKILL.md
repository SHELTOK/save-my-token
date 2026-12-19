---
name: save-my-token
description: Enforce strict token and quota conservation rules during coding, debugging, and workspace tasks across AI IDEs (Antigravity, Cursor, Claude Code). Use whenever generating code, editing workspace files, scaffolding projects, or when the user mentions saving tokens, preventing quota exhaustion, or optimizing IDE agent execution.
---
# Save My Token

Enforce strict token and quota conservation rules for budget-sensitive and weekly-quota IDE workflows without sacrificing code reliability.

## Core Execution Rules

1. **Task-Boundary & Cache-Aware Sessions**
   - Execute one distinct feature, module, or bug fix per session.
   - Do not reset mid-task on rigid turn counts (preserve Prompt Caching hits); reset immediately upon milestone completion or when context exceeds ~30K tokens.
   - Default to single-agent linear execution; never spawn parallel sub-agents or Orchestrator unless explicitly instructed or handling >=3 independent tasks.

2. **Lean Context & Global Rules Cap (300-500 Tokens)**
   - Keep global `AGENTS.md` / rule files strictly under 300-500 tokens; isolate module-specific gotchas into sub-files loaded on demand.
   - Prefer `@`-referenced or named files, plus minimal targeted reads (direct deps, types, tests) needed for the task. Never run blind `grep` scans or read `node_modules`, build outputs (`dist`, `.next`), or unrelated lockfiles (inspect a named lockfile only when required).

3. **Static Checks First & Targeted Test Execution**
   - Run lightweight static checks (`tsc`, `eslint`, linters) before runtime tests to catch syntax/type errors at zero token cost.
   - Avoid unrequested full-suite loops or dev servers. Run targeted tests when requested or needed to verify edits; otherwise print the command. Cap retries at 2.

4. **Anchor-Based Search/Replace & Minimal Output**
   - Output concise Search-and-Replace blocks with 2-3 lines of exact surrounding anchor code instead of line-numbered unified diffs (prevents line-count mismatch retries) or full files.
   - Eliminate greetings, filler, and post-task summaries.

5. **Low Reasoning Depth & Optional Offloading**
   - Default to `Low` thinking effort for routine CRUD and UI edits; escalate to `Medium` only for complex multi-file debugging. Keep total context well below 200K tokens.
   - Optionally suggest offloading architecture design or >100-line batch refactoring to external chat/cheap APIs (with user approval), while completing work in-IDE when preferred.

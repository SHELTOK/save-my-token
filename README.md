# save-my-token

**Quota & token conservation guardrails for weekly-limited IDEs (Antigravity, Cursor, Claude Code, Codex) and budget-sensitive developers.**

Most AI coding rule sets focus on *writing better code*. Almost none stop your agent from burning your entire weekly quota in 2 hours via blind workspace scans, automated test retry loops, and $O(N^2)$ conversation snowballing.

`save-my-token` is a lightweight (<400 tokens), zero-dependency guardrail kit that pairs behavioral constraints with filesystem-level `.ignore` blocks and a cross-session `TASK.md` handoff protocol.

## Quick Start (Zero Dependencies)

Run inside your project root:

```bash
npx save-my-token init          # Install all rules + ignore gates + TASK.md
npx save-my-token init --agy    # Antigravity IDE / Gemini (.agents/skills + .antigravityignore)
npx save-my-token init --cursor # Cursor (.cursorrules + .cursorignore)
npx save-my-token init --claude # Claude Code (CLAUDE.md + .claudeignore)

# Or install the SKILL.md directly via Skills.sh (Vercel skills CLI)
npx skills add SHELTOK/save-my-token
```

### Hard Ignore Gates, Audit & Structural Skeleton (v1.1.0–v1.3.0)

```bash
# Safely create or merge missing ignore patterns into .antigravityignore, .cursorignore, .claudeignore
npx save-my-token ignore
npx save-my-token ignore --dry-run

# Audit rule token budget, unprotected lockfiles, AND stale map/skeleton line counts
npx save-my-token audit
npx save-my-token audit --json

# Generate a compact symbol-line index (.save-my-token-map.md) with explicit truncation markers
npx save-my-token map
npx save-my-token map --stdout

# Generate a scoped AST structural skeleton (reuses host TypeScript when available; zero bundled deps)
npx save-my-token map src/lib/radar --skeleton
npx save-my-token map src/lib/legal-guard/index.ts --skeleton --stdout
```

- **Ignore Gates (`ignore`)**: Blocks lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), `node_modules/`, build outputs (`.next/`, `dist/`, `build/`), and binary assets at the IDE/context indexing layer without overwriting your existing ignore entries.
- **Rule, Hygiene & Freshness Audit (`audit`)**: Estimates rule file token budgets, detects unprotected root lockfiles/build dirs, and checks `.save-my-token-map.md` / `.save-my-token-skeleton.md` against actual file line counts to catch stale line numbers before edits.
- **Symbol-Line Map & Scoped AST Skeleton (`map` / `map <subpath> --skeleton`)**:
  - Default `map` stays fast (zero compiler load) and emits explicit `[truncated: +N symbols/files, read file before editing]` markers so agents never hallucinate omitted declarations.
  - `--skeleton` opportunistically reuses the workspace's own `typescript` compiler (walking up parent `node_modules`) to fold function bodies with exact `Lstart-Lend` ranges, keep exported signatures/types and internal imports only (`./`, `../`, `@/`), and conservatively falls back to indentation-aware signature extraction when `typescript` is absent.
  - Supports single-file refresh (`map path/to/file.ts --skeleton`) and ships with zero-dependency unit tests (`npm test`).

## Two-Tier Recommended Stack

- **Tier 1 — Lightweight Universal Stack (Default: Teams, Multi-IDE, Subagent Swarms):** Use `save-my-token` alone (`init` + `ignore` + `audit` + `map`). Zero background daemons, zero runtime dependencies, works identically across Cursor, Claude Code, Antigravity, and Codex.
- **Complementary with Terminal Stdout Compressors (`rtk`, `jfrog/boost`, `lowfat`):** CLI output filters compress *post-command* terminal logs (`pytest`, `npm test`, `git diff`), whereas `save-my-token` prevents *pre-read and session-level* waste (`.ignore` gates, scoped AST `--skeleton`, 2-retry circuit breakers, and `TASK.md` handoffs). They operate at different layers and stack cleanly together.
- **Tier 2 — Extreme Solo Stack (Antigravity / Claude Code):** Keep `save-my-token` as the behavioral & ignore guardrail layer, and pair it with a local batching MCP accelerator such as [`agy-fast`](https://github.com/INK-Q/agy-fast) to compress multi-turn tool round-trips.
- **Production Agent Stack (Runtime B2B Data):** Saving tokens during coding is half the story; if your agents also enrich company websites or verify B2B emails at runtime, [`searchanything-mcp`](https://github.com/SHELTOK/searchanything-mcp) returns token-lean JSON instead of raw webpage HTML.
- **Production Agent Stack (Runtime Compliance Guardrail):** Keep coding-time cost guardrails (`save-my-token`) separate from runtime PII protection—for self-hosted n8n or AI agents handling Singapore/Malaysia identifiers (`NRIC`, `MyKad`, `UEN`), pair with [`nesthing-legal-guard`](https://github.com/nesthing-ai/nesthing-legal-guard) as a local HTTP/MCP guardrail to mask sensitive fields before LLM calls and rehydrate replies locally.

## Measured Footprint & Context Reduction (Real Repo Baseline)

![Measured Context-Read Reduction](./assets/context-reduction.svg)

Measured directly on a production Next.js + TypeScript workspace (`searchanything-web`, 68 scanned source files, estimated at ~4 chars/token) on **December 18, 2026** (`v1.3.0`):

### 1) Index Overhead & Latency (Why Scoped `--skeleton` Matters)

| Mode | Runtime | Output Size | Est. Tokens | Recommended Usage |
| :--- | :--- | :--- | :--- | :--- |
| `map --stdout` (full repo) | **569 ms** | 6,237 bytes | **~1,560** | Repo-wide navigation (zero TS load) |
| `map src/lib/radar --skeleton` (scoped) | **881 ms** | 9,281 bytes | **~2,321** | Deep module edits (types + folded `Lstart-Lend`) |
| `map --skeleton` (full repo) | 1,254 ms | 25,185 bytes | ~6,297 | Avoid loading full-repo skeleton at once |

### 2) Deterministic 3-Task A/B Context-Read Comparison

| Representative Engineering Task | Control A (Full-File Reads) | Treatment B (`v1.3.0` Skeleton + Targeted Slice) | Context-Read Reduction |
| :--- | :--- | :--- | :--- |
| **Task 1**: Edit `POST` in `api/mcp/route.ts` + check `radar/pipeline.ts` contract | ~5,771 est. tokens | ~2,168 est. tokens | **-62.4%** |
| **Task 2**: Extend `redactText` in `legal-guard/index.ts` + wire `apac-compliance/route.ts` | ~5,184 est. tokens | ~2,824 est. tokens | **-45.5%** |
| **Task 3**: Audit cross-module auth across `api-key.ts`, `masking.ts`, `security.ts` | ~4,125 est. tokens | ~869 est. tokens | **-78.9%** |
| **Root lockfile exposure** (`package-lock.json`) | ~60,158 est. tokens if read | Blocked by ignore gates (`0` indexed) | **~60,158 avoided** |

> Note: Estimates use `Math.ceil(chars / 4)` for deterministic local reproducibility of context-read payloads. Live end-to-end billed LLM tokens and multi-turn Pass@1 outcomes additionally depend on tokenizer, IDE prompt-caching placement (keep static `AGENTS.md` at the prefix head; inject dynamic `map`/`skeleton`/`TASK.md` via `@` at the tail), and model behavior.

## Related Open-Source Tools & Production Services

`save-my-token` stops token waste during **coding**. When your AI agents move into **production**, pair it with these companion guardrails:

### 1. [`searchanything-mcp`](https://github.com/SHELTOK/searchanything-mcp) — Token-Lean B2B Lead Enrichment & Pre-Flight Verification
- **Why use it:** Instead of feeding bloated raw webpage HTML into your agent or burning outreach credits on dead inboxes, it returns stripped, token-lean JSON, runs fast DoH MX/SPF/DMARC checks, and blocks high-risk/disposable targets (`legal@`, `dpo@`, `abuse@`) before an email is ever sent.
- **Quick start:** Connect directly via Remote MCP (`https://searchanything-web.vercel.app/api/mcp`) or run `npx -y searchanything-mcp` (50 free verified domains at [searchanything-web.vercel.app/login](https://searchanything-web.vercel.app/login)).

### 2. [`nesthing-legal-guard`](https://github.com/nesthing-ai/nesthing-legal-guard) — Zero-Dependency Local PII Redaction & HITL Audit Gate
- **Why use it:** Keeps sensitive client identifiers (`NRIC`, `MyKad`, `UEN`, bank cards) inside your own trust boundary *before* any payload leaves for an external LLM (`0.880 ms` P99 latency, zero npm runtime dependencies), and generates tamper-evident SHA-256 audit receipts with fail-closed human approval gates.
- **Quick start:** `git clone https://github.com/nesthing-ai/nesthing-legal-guard.git && cd nesthing-legal-guard && node src/server/http-adapter.ts` (`Node >= 22.18.0`, no `npm install` needed).

### 3. Production Workflow Audits & Managed Governance
- **SME AI Operations & FinOps ([ChainOps](https://chainops-ultralight.vercel.app/safe-agents/)):** Need deterministic n8n/MCP routing, 2-retry budget circuit breakers, and 1-click human sign-off wired into your live ERP, CRM, or invoice workflows?
- **SG/MY Legal AI Compliance ([Nesthing](https://nesthing.com)):** Need turnkey local PII redaction, PDPA/eSPA workflow controls, and verifiable audit trails for boutique and mid-sized law firms?

## Native Antigravity Plugin, Codex, Claude & Gemini Templates

### Install as a Native Antigravity Plugin
This repository ships with a native Antigravity plugin bundle (`plugin.json`, `skills/save-my-token/SKILL.md`, `rules/AGENTS.md`, `assets/logo.svg`). Clone it into your global Antigravity plugins folder to toggle it on/off in **Settings → Customizations**:

```bash
git clone https://github.com/SHELTOK/save-my-token.git ~/.gemini/config/plugins/save-my-token
```

### Codex CLI & Claude Code (1-Command Setup)
```bash
# OpenAI Codex CLI (installs AGENTS.md + TASK.md, ~498 est. tokens)
npx save-my-token init --codex

# Claude Code (installs CLAUDE.md + .claudeignore, ~498 est. tokens)
npx save-my-token init --claude
```

### Web Chat Templates (Gemini Gem / Claude Projects / ChatGPT Custom Instructions)
Using [gemini.google.com](https://gemini.google.com) or [claude.ai](https://claude.ai) without an IDE? Paste the ~498-token rule set below into a **Gemini Gem**, **Gemini Saved Info**, or **Claude Project Instructions**:

<details>
<summary>Click to expand & copy the "Save My Token" Web Template (~498 tokens — works for Gemini Gem, Claude Projects & ChatGPT)</summary>

```markdown
# Save My Token - Quota & Context Guardrails

Enforce strict token and quota conservation rules for budget-sensitive workflows without sacrificing code reliability.

1. Task-Boundary & Cache-Aware Sessions
- Execute one distinct feature, module, or bug fix per session.
- Do not reset mid-task on rigid turn counts; summarize state in under 150 words at milestone completion.

2. Lean Context & Targeted Reads
- Work strictly on files or code snippets provided by the user, plus minimal targeted checks (types, direct dependencies, tests) needed for the task. Never ask for lockfiles, node_modules, or build outputs unless explicitly required.

3. Static Checks First & Targeted Verification
- Prefer lightweight static checks (tsc, eslint, linters) before full test suites. Cap fix retries at 2 attempts before pausing to confirm assumptions.

4. Anchor-Based Search/Replace & Minimal Output
- Output concise Search-and-Replace blocks with 2-3 lines of exact surrounding anchor code instead of rewriting full files.
- Eliminate greetings, filler, and post-task summaries.

5. Calibrated Depth & Honesty
- Default to concise reasoning for routine CRUD/UI edits; escalate only for complex multi-file debugging.
- If a required type definition or dependency is missing from context, ask for that specific snippet before writing code—never guess signatures.
```

</details>

## Disclaimer

Token savings and execution outcomes depend on how you use your LLM and IDE—including prompt scoping, file `@`-referencing, session resets, selected model instruction adherence, and IDE prompt-caching behavior. `save-my-token` provides workflow guardrails to reduce unnecessary consumption, not a guarantee of specific quota reductions, and intentionally trades automated test loops for manual verification.

## License

MIT

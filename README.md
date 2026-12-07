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
```

### Hard Ignore Gates & Token Hygiene Audit (v1.1.0)

```bash
# Safely create or merge missing ignore patterns into .antigravityignore, .cursorignore, .claudeignore
npx save-my-token ignore
npx save-my-token ignore --dry-run

# Audit your rule token footprint & check for unprotected lockfiles/build folders
npx save-my-token audit
npx save-my-token audit --json

# Generate a token-lean symbol-line index (.save-my-token-map.md) for targeted reads
npx save-my-token map
npx save-my-token map --stdout
npx save-my-token map --json
```

- **Ignore Gates (`ignore`)**: Blocks lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), `node_modules/`, build outputs (`.next/`, `dist/`, `build/`), and binary assets at the IDE/context indexing layer without overwriting your existing ignore entries.
- **Rule & Hygiene Audit (`audit`)**: Estimates how many tokens your active rule files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `SKILL.md`) consume per session and warns when large root lockfiles or build folders are left unprotected.
- **Symbol-Line Map (`map`)**: Scans source files (skipping ignored/build dirs) and emits a compact `<file> (<lines>L): <symbol> L<line>` index so agents jump straight to the target line range instead of reading full files.

## Two-Tier Recommended Stack

- **Tier 1 — Lightweight Universal Stack (Default: Teams, Multi-IDE, Subagent Swarms):** Use `save-my-token` alone (`init` + `ignore` + `audit` + `map`). Zero background daemons, zero runtime dependencies, works identically across Cursor, Claude Code, Antigravity, and Codex.
- **Tier 2 — Extreme Solo Stack (Antigravity / Claude Code):** Keep `save-my-token` as the behavioral & ignore guardrail layer, and pair it with a local batching MCP accelerator such as [`agy-fast`](https://github.com/INK-Q/agy-fast) to compress multi-turn tool round-trips.
- **Production Agent Stack (Runtime B2B Data):** Saving tokens during coding is half the story; if your agents also enrich company websites or verify B2B emails at runtime, [`searchanything-mcp`](https://github.com/diamondlee2015-cmd/searchanything-mcp) returns token-lean JSON instead of raw webpage HTML.

## Measured Footprint & Context Reduction (Real Repo Baseline)

Measured directly on a production Next.js + TypeScript workspace (`searchanything-web`, 68 scanned source files, estimated at ~4 chars/token) on **December 7, 2026**:

| Measurement | Baseline (Unprotected / Full Read) | With `save-my-token` | Measured Reduction |
| :--- | :--- | :--- | :--- |
| **Root lockfile exposure** (`package-lock.json`) | ~60,158 est. tokens if indexed/read | Blocked by `.cursorignore` / `.claudeignore` / `.antigravityignore` (`0` indexed) | **~60,158 est. tokens avoided** |
| **Targeted lookup** (`src/app/api/mcp/route.ts`, `POST` handler) | ~3,471 est. tokens (full 423-line read) | ~1,989 est. tokens (targeted `L184–423` read via `map`) | **~42.7% fewer file-read tokens** |
| **Project-wide symbol index** (62 files with symbols) | Multiple exploratory reads/greps | ~1,530 est. tokens total (`.save-my-token-map.md`, 6,120 chars) | **1 compact map covers 62 files** |
| **Active rule overhead** (`AGENTS.md`) | Unbounded custom prompts | **~491 est. tokens** (verified under 500-token soft limit via `audit`) | **< 500 tokens/session** |

> Note: Estimates use `Math.ceil(chars / 4)` for deterministic local reproducibility; actual billed LLM tokens depend on tokenizer, prompt caching, and model behavior.

## Disclaimer

Token savings and execution outcomes depend on how you use your LLM and IDE—including prompt scoping, file `@`-referencing, session resets, selected model instruction adherence, and IDE prompt-caching behavior. `save-my-token` provides workflow guardrails to reduce unnecessary consumption, not a guarantee of specific quota reductions, and intentionally trades automated test loops for manual verification.

## License

MIT

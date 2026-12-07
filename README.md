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
```

- **Ignore Gates (`ignore`)**: Blocks lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), `node_modules/`, build outputs (`.next/`, `dist/`, `build/`), and binary assets at the IDE/context indexing layer without overwriting your existing ignore entries.
- **Rule & Hygiene Audit (`audit`)**: Estimates how many tokens your active rule files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `SKILL.md`) consume per session and warns when large root lockfiles or build folders are left unprotected.

## Benchmark (A/B Real-World Verification)

> Status: Controlled A/B benchmarks on a full-stack TypeScript workspace are scheduled for **December 3, 2026** upon weekly quota reset.

| Benchmark Task (Same Git Baseline) | Baseline (No Guardrails) | With `save-my-token` + `.ignore` | Quota Saved |
| :--- | :--- | :--- | :--- |
| **Task 1:** Add new UI export feature | *Pending Dec 3 run* | *Pending Dec 3 run* | *TBD* |
| **Task 2:** Fix TypeScript build failure | *Pending Dec 3 run* | *Pending Dec 3 run* | *TBD* |

## Disclaimer

Token savings and execution outcomes depend on how you use your LLM and IDE—including prompt scoping, file `@`-referencing, session resets, selected model instruction adherence, and IDE prompt-caching behavior. `save-my-token` provides workflow guardrails to reduce unnecessary consumption, not a guarantee of specific quota reductions, and intentionally trades automated test loops for manual verification.

## License

MIT

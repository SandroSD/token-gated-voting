# AGENTS.md: shared rules for any coding agent in this repo

## Project
Token-gated voting dApp on Solana devnet, capstone of the Encode Club Solana Developer Course. Members deposit a governance token into a program-owned vault; the deposit is their voting weight and stays locked until the proposals they voted on end. A soulbound Token-2022 badge is the gate (V1); per-proposal quadratic weighting is the differentiator (V1). Capstone needs: deployed program, frontend, README (summary, architecture, runbook, trade-offs), failure tests, one-page design note. Full design: `docs/plan.md` (draft until approved in `docs/decisions.md`).
Owner: Sandro. Talks in Spanish; all code, docs and commits in English.

## Pinned versions (do not upgrade)
Anchor 1.1.2 (`anchor-lang` 1.x, TS client `@anchor-lang/core`, web3.js v1 only), Rust 1.89, Solana 3.x, pnpm, Node >= 20.18. Anchor 1.x differs from older tutorials; for current Solana/Anchor APIs prefer the `solana-mcp` tools over memory.

## Hard rules (the "because" matters)
1. Plan first: no program, test or frontend code until the plan is marked APPROVED in `docs/decisions.md`. Because a wrong data model is expensive to change after tests exist.
2. pnpm only; never npm, npx or yarn. Enforced by settings.json.
3. Devnet only; never mainnet RPC URLs, keys or funds.
4. Never read, print, create or commit private keys, seed phrases, keypair JSON (including `target/deploy/*-keypair.json`) or `.env`. Keypairs live outside the repo. Enforced by settings.json and a hook; do not try to work around them.
5. The owner runs `git commit`, `git push`, `anchor` and `solana` commands. Enforced by settings.json. Propose the command; do not assume it ran.
6. Commits use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), one logical change each.
7. Label anything unverified as "unverified". Do not invent APIs, versions or addresses.
8. When a decision is made, add one dated line to `docs/decisions.md`; at the end of a session, rewrite `memory/progress.md` (the `update-progress` skill does it).

## Workflow
- Feature: plan mode, approval, failing tests first, implement (`anchor-instruction` skill), failure tests (`anchor-testing` skill), `security-review`, update progress.
- Bug: reproduce with a failing test first, fix the root cause, confirm invariants still hold.

## Code conventions (path-specific details in `.claude/rules/`)
- One instruction per file under `programs/token-gated-voting/src/instructions/`.
- One `#[error_code]` enum, events via `emit!`, checked arithmetic, `overflow-checks = true`.
- Every instruction ships with failure tests, not only happy paths.

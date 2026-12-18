# AGENTS.md: shared rules for any coding agent in this repo

## Project
Token-gated voting dApp on Solana devnet (Anchor 1.1.2, Rust 1.89, pnpm). Capstone of the Encode Club Solana Developer Course. See `docs/` for the plan.

## Hard rules
1. Plan first. Do not write program, test or frontend code until the plan in `docs/` is marked APPROVED in `memory/decisions.md`.
2. pnpm only. Never use npm, npx or yarn.
3. Devnet only. Never use mainnet RPC URLs, keys or funds.
4. Never read, print, create or commit private keys, seed phrases, keypair JSON or `.env` files. Keypairs live outside the repo (`~/.config/solana/`).
5. English for code, comments, docs and commit messages. Conversations with the owner can be in Spanish.
6. Commits use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`). The owner runs commits and pushes.
7. Anchor and Solana CLI commands are run by the owner in WSL. Propose the command; do not assume it ran.
8. Label anything unverified as "unverified". Do not invent APIs, versions or addresses.

## Code conventions (summary; details in `.claude/rules/`)
- One instruction per file under `programs/token-gated-voting/src/instructions/`.
- One `#[error_code]` enum, events via `emit!`, checked arithmetic, `overflow-checks = true`.
- Every instruction ships with failure tests, not only happy paths.

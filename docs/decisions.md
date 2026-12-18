# Decisions log (date, decision, reason; newest last)

- 2026-12-18: One repo per app; this repo is app 1 of 3. Reason: each is its own portfolio piece.
- 2026-12-18: Design B in the draft plan (deposit escrow + vote lock). Reason: stops double voting and flash-loan weight without historical snapshots.
- 2026-12-18: pnpm only, devnet only, Anchor 1.1.2 pinned. Reason: course constraints and stability.
- 2026-12-18: Owner runs git commits/pushes and all anchor/solana commands (WSL); enforced by settings.json.
- 2026-12-18: AI setup slimmed after an audit: CLAUDE.md imports only @AGENTS.md; commands merged into skills; workflows/ and extra agents removed; fail-closed secrets hook; solana-mcp added. Reason: imports load every session; fewer duplicated pieces.
- PENDING: plan approval (open questions in `docs/plan.md` section 15). No code until APPROVED is recorded here.

# Decisions log (date, decision, reason; newest last)

- 2026-12-18: One repo per app; this repo is app 1 of 3. Reason: each is its own portfolio piece.
- 2026-12-18: Design B in the draft plan (deposit escrow + vote lock). Reason: stops double voting and flash-loan weight without historical snapshots.
- 2026-12-18: pnpm only, devnet only, Anchor 1.1.2 pinned. Reason: course constraints and stability.
- 2026-12-18: Owner runs git commits/pushes and all anchor/solana commands (WSL); enforced by settings.json.
- 2026-12-18: AI setup slimmed after an audit: CLAUDE.md imports only @AGENTS.md; commands merged into skills; workflows/ and extra agents removed; fail-closed secrets hook; solana-mcp added. Reason: imports load every session; fewer duplicated pieces.
- 2026-12-18: Anchor crates pinned exactly (`anchor-lang =1.1.2`, `@anchor-lang/core 1.1.2`). Reason: caret resolved to 1.2.2 while the CLI is 1.1.2.
- 2026-12-18: PLAN APPROVED (`docs/plan.md` v1.0, section 0). Quorum fix: votes require `last_deposit_at <= voting_starts_at`. Differentiator: per-proposal quadratic voting. Scope: 14 instructions (9 MVP + issue/revoke badge + close vote record/proposal) + quadratic; extras (change_vote, set_delegate, update_realm_config) optional. MVP on a classic SPL mint first, Token-2022 badge after. Single realm authority wallet on devnet. Tests on localnet, deploys to devnet only. Reason: portfolio piece of medium size.

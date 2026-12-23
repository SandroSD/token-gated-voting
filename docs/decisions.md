# Decisions log (date, decision, reason; newest last)

- 2026-12-18: One repo per app; this repo is app 1 of 3. Reason: each is its own portfolio piece.
- 2026-12-18: Design B in the draft plan (deposit escrow + vote lock). Reason: stops double voting and flash-loan weight without historical snapshots.
- 2026-12-18: pnpm only, devnet only, Anchor 1.1.2 pinned. Reason: course constraints and stability.
- 2026-12-18: Owner runs git commits/pushes and all anchor/solana commands (WSL); enforced by settings.json.
- 2026-12-18: AI setup slimmed after an audit: CLAUDE.md imports only @AGENTS.md; commands merged into skills; workflows/ and extra agents removed; fail-closed secrets hook; solana-mcp added. Reason: imports load every session; fewer duplicated pieces.
- 2026-12-18: Anchor crates pinned exactly (`anchor-lang =1.1.2`, `@anchor-lang/core 1.1.2`). Reason: caret resolved to 1.2.2 while the CLI is 1.1.2.
- 2026-12-18: PLAN APPROVED (`docs/plan.md` v1.0, section 0). Quorum fix: votes require `last_deposit_at <= voting_starts_at`. Differentiator: per-proposal quadratic voting. Scope: 14 instructions (9 MVP + issue/revoke badge + close vote record/proposal) + quadratic; extras (change_vote, set_delegate, update_realm_config) optional. MVP on a classic SPL mint first, Token-2022 badge after. Single realm authority wallet on devnet. Tests on localnet, deploys to devnet only. Reason: portfolio piece of medium size.
- 2026-12-23: One `#[error_code]` enum (`VoteError`); counter example removed with the first real instruction. Reason: avoids a second enum clashing in the IDL (unverified) and keeps error codes stable.
- 2026-12-23: Pure rules live in `utils/` (math, validation, withdraw lock check) with Rust unit tests. Reason: the lock logic cannot be tested end to end before votes exist, and unit tests run without a validator.
- 2026-12-23: Test helpers send transactions through `provider.sendAndConfirm`; users get SOL by transfer. Reason: spl-token helpers and airdrops produced "Blockhash not found" on the local validator.
- 2026-12-23: `voter.active_proposals` counts the voter's own non-terminal proposals (Draft or Active) and blocks withdrawals. Reason: a proposer cannot create a proposal and then pull the weight out.


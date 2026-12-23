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

- 2026-12-23: `finalize_proposal` is permissionless and `cancel_proposal` is allowed to the proposer (no votes yet) or the realm authority (until the voting window ends); both free the proposer's `active_proposals` slot. Quorum and pass checks live in `utils/tally.rs` and are unit-tested.
- 2026-12-23: Tests that need a vote inside a short voting window activate the proposal and cast the votes in one transaction. Reason: on the local validator the on-chain clock moved past 2 to 8 s windows before a separate vote arrived (cause not verified), so separate transactions are not reliable.
- 2026-12-23: The membership gate is set with its own instruction `enable_membership_gate` (authority, once) instead of an optional account in `initialize_realm`. Reason: keeps realm creation unchanged and the earlier tests untouched. A valid badge mint is Token-2022, 0 decimals, no supply, NonTransferable, with the realm as mint authority and permanent delegate. A revoked member can no longer vote but can still withdraw.
- 2026-12-23: Governance mints with TransferFee, TransferHook, PermanentDelegate, DefaultAccountState, ConfidentialTransferMint or Pausable are rejected (`UnsupportedMintExtension`). Reason: each breaks deposit accounting or lets a third party move vault funds.
- 2026-12-23: `close_vote_record` accepts a proposal that no longer exists (system-owned address means closed, since only this program can create that PDA). Proposal ids only grow, so a closed address is never reused.

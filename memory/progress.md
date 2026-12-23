# Handoff (rewrite at the end of each session; max 30 lines)

Goal: App 1, token-gated voting dApp (Anchor 1.1.2 pinned, devnet).

Done (all pushed, `cargo test` + `anchor test` green)
- Repo, AI structure (audited), Anchor workspace, versions pinned. Plan APPROVED (`docs/plan.md` v1.0, section 0).
- Skeleton: `utils/math.rs`, `utils/validation.rs`, `state/*` (sizes tested = plan), `error.rs` (VoteError), `events.rs`, counter example removed.
- Instructions: `initialize_realm`, `create_voter`, `deposit` (credits received amount, sets last_deposit_at), `withdraw` (lock rules unit-tested; TokensLocked end-to-end test waits for proposals).
- Tests: Rust unit tests + 21 mocha tests (plan #1, #2, #4, #5, #6 done).

Next (build order, plan mode, failing tests first)
1. Proposal lifecycle: create_proposal, activate_proposal (in progress), cast_vote (Linear), finalize, cancel + failure tests (#7 to #14, #17 to #21, #26).
2. Quadratic mode, then Token-2022 badge (issue/revoke, create_voter gate, mint extension check), close instructions.
3. Devnet deploy + smoke script, frontend, README.

Open notes
- `create_voter` gate and the Token-2022 extension check on `initialize_realm` are deferred to the badge step.
- Test #15 (TokensLocked after voting) needs cast_vote.
- Test helpers: use `provider.sendAndConfirm` (spl-token helpers failed with "Blockhash not found"); users are funded by transfer, not airdrop.

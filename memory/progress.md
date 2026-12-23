# Handoff (rewrite at the end of each session; max 30 lines)

Goal: App 1, token-gated voting dApp (Anchor 1.1.2 pinned, devnet).

Done (all pushed, `anchor test` green: 56 mocha tests)
- Repo, AI structure (audited), Anchor workspace, versions pinned. Plan APPROVED (`docs/plan.md` v1.0, section 0).
- Skeleton: `utils/{math,validation,tally}.rs`, `state/*` (sizes tested = plan), `error.rs` (VoteError), `events.rs`.
- Instructions: `initialize_realm`, `create_voter`, `deposit`, `withdraw`, `create_proposal`, `activate_proposal`, `cast_vote` (Linear and Quadratic), `finalize_proposal` (permissionless), `cancel_proposal`.
- Tests: Rust unit tests + 56 mocha tests (plan #1 to #14, #17 to #21, #26 done).

Next (build order, plan mode, failing tests first)
1. Token-2022 soulbound badge: issue/revoke, `create_voter` gate, mint extension check on `initialize_realm`.
2. Close instructions (`close_vote_record`, `close_proposal`); optional extras (`change_vote`, `set_delegate`, `update_realm_config`).
3. Devnet deploy + smoke script (real voting windows of a few minutes), frontend (5 screens + admin panel), README + design note.

Open notes
- `create_voter` gate and the Token-2022 extension check are deferred to the badge step.
- Test helpers: use `provider.sendAndConfirm` (spl-token helpers failed with "Blockhash not found"); users are funded by transfer, not airdrop.
- Local validator clock: voting windows of 2 to 8 s were already closed before a separate vote tx arrived. Cause NOT verified. Tests that vote in a short window must activate and vote in ONE transaction (`openAndVote`); `waitForEnd` polls on-chain block time.
- Known limit: after `cancel_proposal` on an Active proposal, voters keep their tokens locked until the original end time.

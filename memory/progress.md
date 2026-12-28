# Handoff (rewrite at the end of each session; max 30 lines)

Goal: App 1, token-gated voting dApp (Anchor 1.1.2 pinned, devnet).

Done (all pushed; `cargo test` 48 and `anchor test` 73 green)
- Repo, AI structure (audited), Anchor workspace, versions pinned. Plan APPROVED (`docs/plan.md` v1.0, section 0).
- Skeleton: `utils/{math,validation,tally}.rs`, `state/*` (sizes tested = plan), `error.rs` (VoteError), `events.rs`.
- Instructions (all 14 planned + `enable_membership_gate`): `initialize_realm` (rejects unsafe Token-2022 extensions on the governance mint), `create_voter` and `cast_vote` (badge gate), `deposit`, `withdraw`, `create_proposal`, `activate_proposal`, `finalize_proposal` (permissionless), `cancel_proposal`, `enable_membership_gate`, `issue_membership`, `revoke_membership`, `close_vote_record`, `close_proposal`. Votes are Linear or Quadratic.
- Tests: 48 Rust unit tests + 73 mocha tests (plan #1 to #15, #17 to #21, #26, #28, #30, #31 done).

Devnet: deployed (v3 build) and `scripts/smoke-devnet.ts` green on 2026-12-28. See docs/decisions.md for the v3 build steps.

Frontend (`app/`, Vite 7 + React 19 + wallet-adapter, run with `pnpm dev`; seed a demo realm with `SEED_MEMBER=<pubkey> anchor run seed --provider.cluster devnet`)
- Verified by hand on devnet with Phantom (2026-12-28): open realm, create voter, deposit, create proposal, activate, vote, finalize, close vote record, close proposal.
- Not built yet: admin panel (issue / revoke badges), withdraw checked only up to the lock time, proposal detail page, delegate, live updates.

Next (build order)
1. Decide: stay on Anchor 1.1.2 with the manual v3 build, or move to Anchor 1.2.x (builds v3 by default; re-run all tests).
2. Optional extras: `change_vote`, `set_delegate`, `update_realm_config` (cut first if time is short).
3. Frontend: admin panel to issue / revoke badges, withdraw test, dedicated RPC endpoint; then README + design note.

Open notes
- `create_voter` gate and the Token-2022 extension check are deferred to the badge step.
- Test helpers: use `provider.sendAndConfirm` (spl-token helpers failed with "Blockhash not found"); users are funded by transfer, not airdrop.
- Local validator clock: voting windows of 2 to 8 s were already closed before a separate vote tx arrived. Cause NOT verified. Tests that vote in a short window must activate and vote in ONE transaction (`openAndVote`); `waitForEnd` polls on-chain block time.
- Known limit: after `cancel_proposal` on an Active proposal, voters keep their tokens locked until the original end time.

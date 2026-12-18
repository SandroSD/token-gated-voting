# Handoff (rewrite at the end of each session; max 30 lines)

Goal: App 1, token-gated voting dApp (Anchor 1.1.2 pinned, devnet).

Done
- Repo, AI structure (audited), Anchor scaffold (multiple template, mocha, pnpm), versions pinned, example test passes.
- Plan APPROVED (`docs/plan.md` v1.0, section 0).

Next (build order, plan mode, failing tests first)
1. Skeleton: `state/` (Realm, Voter, Proposal, VoteRecord), `error.rs` (VoteError), `events.rs`, `utils/math.rs` (isqrt, checked helpers) with unit tests. Remove the example `initialize`/`increment` counter.
2. `initialize_realm`, `create_voter`, `deposit` (sets last_deposit_at), `withdraw` + tests.
3. Proposal lifecycle: create, activate, cast_vote (Linear), finalize, cancel + failure tests.
4. Quadratic mode, then Token-2022 badge (issue/revoke), close instructions.
5. Devnet deploy + smoke script, frontend, README.

Blockers: none.

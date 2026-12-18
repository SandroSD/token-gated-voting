---
name: anchor-testing
description: Use when writing mocha tests for the Anchor program, including failure cases, invariants and time-dependent flows.
---

# Writing tests

- Setup helpers in `tests/helpers/` (keypairs, airdrop, mint creation, PDA derivation, realm/voter factories).
- Structure: one `describe` per instruction; `it` per case; assert the exact error name/code.
- After every flow call `assertInvariants(realm)`: vault amount == realm.total_deposited == sum(voter.deposited); tallies == sum(vote record weights).
- Time: configure short voting windows for devnet; use LiteSVM `setClock` for exact timestamps.
- The full matrix is in `docs/plan.md` section 10; tag each test with its matrix number in the title.

Reference: `.claude/rules/testing.md`.

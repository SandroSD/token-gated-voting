---
name: anchor-testing
description: Writes or reviews mocha tests for this Anchor program, including failure cases, invariant checks and time-dependent flows. Use when asked to add tests, list failure cases for an instruction, or check test coverage under tests/.
---

# Writing tests

1. For the instruction in question, enumerate every failure case: wrong signer, wrong mint, wrong state, time window, zero amount, overflow, duplicate action, lock still active, wrong account owner.
2. Check which cases already exist in `tests/`; write the missing ones. The full matrix is in `docs/plan.md` section 10; put the matrix number in each test title.
3. Structure: one `describe` per instruction, one `it` per case, assert the specific error name/code (not just "it failed"). Shared helpers in `tests/helpers/`.
4. After every flow call `assertInvariants`: vault amount == realm.total_deposited == sum(voter.deposited); tallies == sum(vote record weights).
5. Time: configure short voting windows (5 to 10 s) on devnet; use LiteSVM `setClock` when an exact unix timestamp is needed (warp_to_slot does not change it).
6. Tests create their own keypairs and airdrop devnet SOL; never read the owner's wallet file.
7. Report a table: case, expected error, test file, status. Ask Sandro to run `anchor test`.

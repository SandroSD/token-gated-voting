---
paths:
  - "tests/**"
---

# Testing rules

- TypeScript + mocha with `@anchor-lang/core` (web3.js v1 only).
- Every instruction needs happy-path and failure tests. Assert the specific error code or message, not just "it failed".
- After every flow, assert the invariants: vault balance == realm.total_deposited == sum of voter deposits; tally weights == sum of vote records.
- Time-dependent tests: use short configurable voting windows (5 to 10 s) on devnet; use LiteSVM `setClock` when a unix timestamp must be set (warp_to_slot does not change it).
- Tests create their own keypairs and airdrop devnet SOL; never read the user's wallet file.
- One test file per area (realm, deposit, proposal, voting, finalize); shared helpers in `tests/helpers/`.

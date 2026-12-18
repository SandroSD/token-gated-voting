---
name: anchor-instruction
description: Use when writing or changing an Anchor 1.x program instruction in this repo (accounts struct, handler, errors, events).
---

# Writing an instruction

1. Open the instruction row in `docs/plan.md` (signer, key checks, effect).
2. Create `programs/token-gated-voting/src/instructions/<name>.rs` with the `#[derive(Accounts)]` struct and the handler together; re-export in `instructions.rs`; wire in `lib.rs`.
3. Account constraints: `seeds` + `bump`, `has_one`, typed `Account<T>`, `InterfaceAccount` for token accounts.
4. Handler order: validate state and time, compute with checked math, mutate state, CPI last, emit the event.
5. Add the error variants to the single `VoteError` enum; never reuse a message for a different failure.
6. Run `cargo check` (the owner runs `anchor build`). Then use `/failure-tests <name>`.

Reference: `.claude/rules/anchor-programs.md`.

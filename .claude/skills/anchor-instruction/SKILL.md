---
name: anchor-instruction
description: Adds or changes an on-chain instruction in this Anchor 1.1.2 program (Accounts struct, constraints, handler, errors, events), writing the spec and failing tests first. Use when asked to add, modify or debug an instruction, account constraint, PDA or CPI under programs/.
---

# Anchor instruction workflow

1. Confirm the plan is APPROVED in `docs/decisions.md`. If not, stop and say so.
2. Read the instruction's row and the account tables in `docs/plan.md`. Write a short spec: accounts (seeds, constraints), checks, state changes, events, errors.
3. List happy-path and failure tests before code (use the `anchor-testing` skill).
4. Implement in `programs/token-gated-voting/src/instructions/<name>.rs`, re-export in `instructions.rs`, wire in `lib.rs`. Handler order: validate state and time, compute with checked math, mutate state, CPI last, emit the event.
5. Constraint checklist: `reference/constraints.md`. Anchor 1.x gotchas: `reference/anchor-1x.md`.
6. Run `cargo fmt --all -- --check` and `cargo clippy --all-targets -- -D warnings`. Ask Sandro to run `anchor build` / `anchor test` and paste the output.
7. Do not commit. List changed files and a Conventional Commit message for Sandro.

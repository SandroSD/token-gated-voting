---
paths:
  - "programs/**/*.rs"
---

# Anchor program rules

## Syntax (Anchor 1.1.2)
- Anchor 1.x only; do not copy 0.x tutorial code. Known differences: `CpiContext::new` takes the program `Pubkey` (not an `AccountInfo`), duplicate mutable accounts are rejected by default, only one `#[error_code]` per program.
- One instruction per file in `instructions/`; account struct and handler together.

## Account and token safety
- Validate every state account with seeds + bump, `has_one` and typed `Account<T>`. Use `init` only on state accounts; never `init_if_needed` on them.
- Token moves: `transfer_checked` via the Token interface (`Interface<TokenInterface>`, `InterfaceAccount`). Pin mint and token program to values stored in the Realm.
- Credit the amount actually received (vault balance delta), not the requested amount.
- No `remaining_accounts`, no arbitrary CPI; every unchecked account needs a `/// CHECK:` comment explaining why it is safe. CPI targets are verified program ids.
- Close accounts only in terminal states; rent goes to the original payer.

## Math, time, errors
- All arithmetic uses `checked_*`; tallies are `u128`; ratios by cross-multiplication; no floats; no unchecked casts.
- Time from `Clock::get()?.unix_timestamp`; explicit guards on vote, finalize and withdraw (check `>=` vs `>`).
- One `#[error_code]` enum (`VoteError`); `emit!` an event for every state change.

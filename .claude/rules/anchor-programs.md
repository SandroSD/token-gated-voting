---
paths:
  - "programs/**/*.rs"
---

# Anchor program rules

- Anchor 1.1.2 syntax only (`anchor-lang` 1.x). Do not copy 0.x tutorial code (`CpiContext::new` takes the program id, not an `AccountInfo`).
- Validate every state account with seeds + bump, `has_one` and typed `Account<T>`. Use `init` only on state accounts; never `init_if_needed` on them.
- Token moves: `transfer_checked` through the Token interface (`Interface<TokenInterface>`, `InterfaceAccount`). Pin mint and token program to values stored in the Realm.
- Credit the amount actually received (vault balance delta), not the requested amount.
- All arithmetic uses `checked_*`; tallies are `u128`; ratios compare by cross-multiplication. No floats.
- Time comes from `Clock::get()?.unix_timestamp`. Guard vote, finalize and withdraw with explicit time checks.
- One `#[error_code]` enum (`VoteError`). Emit an event for every state change with `emit!`.
- No `remaining_accounts`, no arbitrary CPI, no unchecked accounts without a `/// CHECK:` comment that explains why it is safe.
- Close accounts only in terminal states and send rent to the original payer.
- One instruction per file in `instructions/`; account structs and handler together.

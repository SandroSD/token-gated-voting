---
name: security-review
description: Reviews changed Anchor program code (and the React client) for Solana-specific vulnerabilities and reports findings without editing files. Use before the owner commits any change under programs/ or app/src/, or when asked for a security check.
---

# Security review

Review the current diff (`git diff`) against `.claude/rules/anchor-programs.md`. Check:

- Account validation: owner, discriminator, seeds/bump, signer, `has_one`; no unchecked accounts.
- Token safety: pinned mint and token program, `transfer_checked`, received-amount accounting, Token-2022 extension handling.
- Authority: who can change config, issue or revoke the badge, cancel proposals; each documented as a trust assumption in the README.
- Arithmetic: checked ops, u128 tallies, no truncating casts.
- Time: every window check present with the right comparison.
- Duplicate action: VoteRecord `init` is the duplicate-vote guard; no `init_if_needed`.
- Close: terminal states only, rent to the right payer.
- Client: devnet-only cluster config, no keys or secrets in app code, nothing sensitive in the diff.

Output a table: severity | file:line | issue | suggested fix. Do not change code unless asked.

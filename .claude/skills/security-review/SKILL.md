---
name: security-review
description: Use when reviewing program code for Solana-specific vulnerabilities before a commit or deploy.
---

# Security review checklist

- Account validation: owner, discriminator, seeds/bump, signer, `has_one`; no unchecked accounts.
- Token safety: pinned mint and token program, `transfer_checked`, received-amount accounting, Token-2022 extension rejection where required.
- Authority: who can change config, issue or revoke the badge, cancel proposals; document each as a trust assumption.
- Arithmetic: checked ops, u128 tallies, no truncating casts.
- Time: every window check present and uses the correct comparison (`>=` vs `>`).
- Duplicate action: VoteRecord `init` is the duplicate-vote guard; no `init_if_needed`.
- Close: only terminal states; rent to the right payer; no revival.
- Secrets: nothing sensitive in the diff.

Output a findings table (severity, location, fix).

---
description: Review the current diff against the security checklist
disable-model-invocation: true
---

Review the current uncommitted changes (`git diff`) against `.claude/rules/security.md`, `.claude/rules/anchor-programs.md` and section 12 of `docs/plan.md`. Check: seeds and bumps, signer and `has_one` constraints, mint and token program pinning, checked math, time guards, close semantics, no `remaining_accounts`, no secrets in the diff. Output a table of findings with severity and a suggested fix. Do not change code unless asked.

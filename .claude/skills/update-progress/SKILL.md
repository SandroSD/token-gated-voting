---
name: update-progress
description: Rewrites the short session handoff in memory/progress.md and logs new decisions in docs/decisions.md. Use at the end of a work session or when the owner asks to update progress.
disable-model-invocation: true
---

1. Rewrite (do not append to) `memory/progress.md`, at most 30 lines: goal, done, next step, blockers.
2. Add any new decision as one dated line in `docs/decisions.md` (date, decision, reason).
3. Do not commit; tell Sandro which files changed.

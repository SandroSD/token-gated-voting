# Workflow: fix a bug

1. Reproduce with a failing test first (owner runs it, pastes the output).
2. Find the root cause; state it in one sentence.
3. Fix the smallest thing that removes the cause.
4. Confirm the new test passes and the invariants still hold.
5. Add a line to `memory/decisions.md` if the fix changes a rule or design.
6. Commit as `fix: ...`.

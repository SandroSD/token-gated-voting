# Workflow: review a change

1. Read the diff (`git diff`, `git log`).
2. Run `/security-check` or delegate to the `security-reviewer` agent.
3. Check tests: every new branch has a happy and a failure test; invariants asserted.
4. Check docs and `memory/progress.md` are updated.
5. Summarize: blockers, suggestions, nits. Do not change code unless asked.

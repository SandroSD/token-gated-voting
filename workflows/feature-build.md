# Workflow: build one feature (one instruction or one screen)

1. Confirm the plan is APPROVED (`memory/decisions.md`). If not, stop.
2. Spec from `docs/plan.md`: accounts, checks, effects, errors, events.
3. List tests (happy + failure) before code.
4. Write code (`.claude/skills/anchor-instruction`).
5. Write tests (`/failure-tests <name>`), run them (owner runs `anchor test`).
6. `/security-check`, fix findings.
7. Update docs and `memory/progress.md` (`/update-progress`).
8. Owner commits with a Conventional Commit message and pushes.

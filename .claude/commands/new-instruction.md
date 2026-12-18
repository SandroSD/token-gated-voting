---
description: Spec first, then tests list, then code for one program instruction
argument-hint: <instruction_name>
disable-model-invocation: true
---

Work on the instruction `$ARGUMENTS` following `workflows/feature-build.md`.

1. Read the instruction's row and the account tables in `docs/plan.md`. Stop and say so if the plan is not APPROVED in `memory/decisions.md`.
2. Write a short spec: accounts (with seeds and constraints), checks, state changes, events, errors.
3. List the happy-path and failure tests before writing code.
4. Only then write the instruction file and the tests.
5. Run the checks in `/security-check` and summarize results. Do not commit; list the files changed and a Conventional Commit message for the owner.

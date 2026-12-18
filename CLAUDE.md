@AGENTS.md
@memory/project-context.md
@memory/decisions.md
@memory/progress.md

## Claude Code specifics
- Follow `.claude/rules/` (some rules apply only to matching paths).
- Use the commands in `.claude/commands/` for repeatable steps (`/new-instruction`, `/failure-tests`, `/security-check`, `/update-progress`).
- Delegate reviews to the subagents in `.claude/agents/` when a change touches money-moving or authority logic.
- Playbooks live in `workflows/`. Read the matching one before a feature, bug fix or review.
- After each completed step, update `memory/progress.md`.

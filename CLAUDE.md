@AGENTS.md

## Claude Code specifics
- Non-trivial changes: start in plan mode (Shift+Tab) and wait for my approval before editing.
- Verify your own work (once the Anchor project is scaffolded), from the repo root:
  - `cargo fmt --all -- --check`
  - `cargo clippy --all-targets -- -D warnings`
  - `pnpm --dir app lint` and `pnpm --dir app test`
- I run every `anchor` and `solana` command myself (they are denied in settings). When a step needs one, print the exact command, then wait for my output. If a test needs the built `.so`, ask me to run `anchor build`.
- Decisions log: `docs/decisions.md`. Session handoff: `memory/progress.md`. Read them only when the task needs them; never assume their content.
- Before I commit, run the `security-review` skill on changed files under `programs/`.
<!-- Maintainer note: keep this file under 40 lines; @imports load in full every session. -->

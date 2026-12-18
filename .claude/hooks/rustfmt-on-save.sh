#!/usr/bin/env bash
# PostToolUse: format the Rust workspace after a .rs edit. Best effort; never blocks.
command -v jq >/dev/null 2>&1 || exit 0
f="$(jq -r '.tool_input.file_path // empty')"
[[ "$f" == *.rs ]] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -f Cargo.toml ] || exit 0
command -v cargo >/dev/null 2>&1 || exit 0
cargo fmt --all 1>&2 || true
exit 0

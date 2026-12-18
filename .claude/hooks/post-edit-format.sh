#!/usr/bin/env bash
# PostToolUse hook: formats edited Rust files. Best effort; never blocks (exit 2 is ignored here anyway).
input="$(cat)"
path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')"
case "$path" in
  *.rs) command -v rustfmt >/dev/null 2>&1 && rustfmt --edition 2021 "$path" >/dev/null 2>&1 ;;
esac
exit 0

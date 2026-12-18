#!/usr/bin/env bash
# PreToolUse hook: blocks writes to secrets and keypairs.
# Exit code 2 blocks the tool call; stderr is shown to Claude.
input="$(cat)"
path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')"
[ -z "$path" ] && exit 0
case "$path" in
  *.env|*/.env|*/.env.*|*-keypair.json|*/id.json|*.pem|*.key|*/wallet*.json|*/.config/solana/*)
    echo "Blocked: '$path' looks like a secret or keypair file. Keep keys outside the repo." >&2
    exit 2
    ;;
esac
exit 0

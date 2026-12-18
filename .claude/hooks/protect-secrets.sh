#!/usr/bin/env bash
# PreToolUse guard: block access to secret-looking paths or commands. Fails CLOSED (exit 2 blocks).
set -uo pipefail

if ! command -v jq >/dev/null 2>&1; then
  echo "protect-secrets: jq is not installed (sudo apt install jq). Blocking to be safe." >&2
  exit 2
fi

input="$(cat)"
target="$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.command // empty' 2>/dev/null)" || {
  echo "protect-secrets: could not parse hook input. Blocking to be safe." >&2
  exit 2
}

# Allow the committed template explicitly.
if printf '%s' "$target" | grep -Eq '(^|/)\.env\.example$'; then exit 0; fi

secret_re='(^|[/ ])\.env($|[. ])|keypair[^/ ]*\.json|(^|/)id\.json|\.config/solana|target/deploy/[^ ]*\.json|\.pem($| )'
if printf '%s' "$target" | grep -Eiq "$secret_re"; then
  echo "Blocked by protect-secrets: '$target' looks like a key or .env file. Ask Sandro to handle it manually." >&2
  exit 2
fi
exit 0

# Security rules (always on)

- Never read, write, print or commit keypairs, seed phrases, `.env` files or wallet JSON.
- Devnet only. Refuse mainnet endpoints or funds.
- Before finishing any change to a program instruction, run through `/security-check`.
- Authority powers (realm authority, upgrade authority, badge revocation) must be documented in the README as trust assumptions.
- Do not add dependencies without saying why; prefer versions pinned in the lockfile.

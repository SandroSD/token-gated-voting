# Anchor 1.x gotchas (from the Anchor 1.0 changelog and release notes; verify against the version pinned in this repo)

- TypeScript package is `@anchor-lang/core` (not `@coral-xyz/anchor`); it works only with web3.js v1.
- `CpiContext::new` takes the program `Pubkey`.
- Duplicate mutable accounts are rejected by default.
- `anchor test` defaults to Surfpool; `anchor init` defaults to a Rust LiteSVM test template (use `--test-template mocha` for TypeScript tests).
- Rust MSRV for `anchor-lang` 1.1.x is 1.89 (matches `rust-toolchain.toml`).
- Newer Anchor releases (1.2.x) exist; this project stays on 1.1.2. Mark any 1.2-only advice as such.

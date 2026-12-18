# Constraint checklist

- Seeds and canonical bump on every PDA (`seeds = [...], bump = account.bump`).
- Signer: `Signer<'info>` for every authority; `has_one = authority` where state stores it.
- Owner/discriminator: typed `Account<'info, T>`, `InterfaceAccount<'info, TokenAccount>` for tokens.
- Token accounts: `token::mint`, `token::authority`, `token::token_program` pinned.
- Init: `init` + `payer` + `space = 8 + T::INIT_SPACE`; never reuse an account for a second `init`.
- Close: `close = <original payer>` only in terminal states.
- Time: window checks present on vote / finalize / withdraw.

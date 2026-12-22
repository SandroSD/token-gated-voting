use anchor_lang::prelude::*;

// Example account from the Anchor template. Removed once the first real instruction exists.
#[account]
#[derive(InitSpace)]
pub struct Counter {
    pub count: u64,
    pub authority: Pubkey,
}

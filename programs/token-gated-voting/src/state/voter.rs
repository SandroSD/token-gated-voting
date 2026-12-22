use anchor_lang::prelude::*;

/// A member's deposit record. PDA seeds: `[VOTER_SEED, realm, owner]`.
#[account]
#[derive(InitSpace)]
pub struct Voter {
    pub realm: Pubkey,
    pub owner: Pubkey,
    pub delegate: Option<Pubkey>,
    pub deposited: u64,
    /// Deposit cannot be withdrawn before this unix timestamp.
    pub lock_until: i64,
    /// Unix timestamp of the latest deposit. Votes need `last_deposit_at <= proposal.voting_starts_at`.
    pub last_deposit_at: i64,
    pub active_proposals: u8,
    pub votes_cast: u32,
    pub bump: u8,
    pub reserved: [u8; 32],
}

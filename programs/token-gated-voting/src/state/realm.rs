use anchor_lang::prelude::*;

/// Governance configuration. PDA seeds: `[REALM_SEED, authority, name]`.
#[account]
#[derive(InitSpace)]
pub struct Realm {
    pub authority: Pubkey,
    pub governance_mint: Pubkey,
    pub governance_token_program: Pubkey,
    /// Membership badge mint. `Pubkey::default()` means "no gate".
    pub membership_mint: Pubkey,
    #[max_len(32)]
    pub name: String,
    pub min_weight_to_propose: u64,
    pub min_voting_secs: i64,
    pub max_voting_secs: i64,
    pub quorum_bps: u16,
    pub pass_threshold_bps: u16,
    pub max_active_proposals: u8,
    pub proposal_count: u64,
    pub total_deposited: u64,
    pub bump: u8,
    pub vault_bump: u8,
    pub reserved: [u8; 64],
}

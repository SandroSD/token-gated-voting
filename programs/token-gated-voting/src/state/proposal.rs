use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ProposalState {
    Draft,
    Active,
    Succeeded,
    Defeated,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum WeightMode {
    Linear,
    Quadratic,
}

/// A proposal. PDA seeds: `[PROPOSAL_SEED, realm, id_le_bytes]`.
/// `realm` is the first field so memcmp filters at offset 8 work.
#[account]
#[derive(InitSpace)]
pub struct Proposal {
    pub realm: Pubkey,
    pub id: u64,
    pub proposer: Pubkey,
    #[max_len(64)]
    pub title: String,
    #[max_len(128)]
    pub description_uri: String,
    pub description_hash: [u8; 32],
    pub state: ProposalState,
    pub weight_mode: WeightMode,
    pub created_at: i64,
    pub voting_secs: i64,
    pub voting_starts_at: i64,
    pub voting_ends_at: i64,
    /// Snapshot of the realm parameters at creation.
    pub quorum_bps: u16,
    pub pass_threshold_bps: u16,
    /// `realm.total_deposited` at activation.
    pub quorum_base: u64,
    pub yes_weight: u128,
    pub no_weight: u128,
    pub abstain_weight: u128,
    /// Sum of raw deposited tokens that took part (mode independent).
    pub participating_raw: u64,
    pub vote_count: u32,
    pub bump: u8,
    pub reserved: [u8; 32],
}

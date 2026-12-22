use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum VoteChoice {
    Yes,
    No,
    Abstain,
}

/// One vote per (proposal, voter). PDA seeds: `[VOTE_SEED, proposal, voter_owner]`.
/// A second `init` on the same PDA fails, which is the duplicate-vote guard.
#[account]
#[derive(InitSpace)]
pub struct VoteRecord {
    pub proposal: Pubkey,
    pub voter: Pubkey,
    pub choice: VoteChoice,
    pub raw_amount: u64,
    pub weight: u64,
    pub voted_at: i64,
    pub change_count: u8,
    pub bump: u8,
    pub reserved: [u8; 16],
}

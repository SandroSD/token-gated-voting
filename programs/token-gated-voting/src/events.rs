use anchor_lang::prelude::*;

use crate::state::{ProposalState, VoteChoice, WeightMode};

// Events are the audit trail: they survive account closure, so each one carries
// enough data to rebuild history without reading the (possibly closed) accounts.

#[event]
pub struct RealmCreated {
    pub realm: Pubkey,
    pub authority: Pubkey,
    pub governance_mint: Pubkey,
    pub quorum_bps: u16,
    pub pass_threshold_bps: u16,
}

#[event]
pub struct RealmUpdated {
    pub realm: Pubkey,
    pub quorum_bps: u16,
    pub pass_threshold_bps: u16,
    pub min_weight_to_propose: u64,
}

#[event]
pub struct VoterCreated {
    pub realm: Pubkey,
    pub owner: Pubkey,
}

#[event]
pub struct Deposited {
    pub realm: Pubkey,
    pub owner: Pubkey,
    /// Amount actually credited (vault balance delta), not the requested amount.
    pub amount: u64,
    pub total_deposited: u64,
}

#[event]
pub struct Withdrawn {
    pub realm: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
    pub total_deposited: u64,
}

#[event]
pub struct DelegateSet {
    pub realm: Pubkey,
    pub owner: Pubkey,
    pub delegate: Option<Pubkey>,
}

#[event]
pub struct ProposalCreated {
    pub realm: Pubkey,
    pub proposal: Pubkey,
    pub id: u64,
    pub proposer: Pubkey,
    pub weight_mode: WeightMode,
}

#[event]
pub struct ProposalActivated {
    pub proposal: Pubkey,
    pub voting_starts_at: i64,
    pub voting_ends_at: i64,
    pub quorum_base: u64,
}

#[event]
pub struct VoteCast {
    pub proposal: Pubkey,
    pub voter: Pubkey,
    pub choice: VoteChoice,
    pub raw_amount: u64,
    pub weight: u64,
}

#[event]
pub struct VoteChanged {
    pub proposal: Pubkey,
    pub voter: Pubkey,
    pub old_choice: VoteChoice,
    pub new_choice: VoteChoice,
}

/// Full tally, so the result survives `close_proposal`.
#[event]
pub struct ProposalFinalized {
    pub proposal: Pubkey,
    pub state: ProposalState,
    pub yes_weight: u128,
    pub no_weight: u128,
    pub abstain_weight: u128,
    pub participating_raw: u64,
    pub quorum_base: u64,
    pub vote_count: u32,
}

#[event]
pub struct ProposalCancelled {
    pub proposal: Pubkey,
    pub cancelled_by: Pubkey,
}

#[event]
pub struct ProposalClosed {
    pub proposal: Pubkey,
    pub proposer: Pubkey,
}

#[event]
pub struct MemberIssued {
    pub realm: Pubkey,
    pub member: Pubkey,
}

#[event]
pub struct MemberRevoked {
    pub realm: Pubkey,
    pub member: Pubkey,
}

#[event]
pub struct MembershipGateEnabled {
    pub realm: Pubkey,
    pub membership_mint: Pubkey,
}

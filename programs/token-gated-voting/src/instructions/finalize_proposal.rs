use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::VoteError,
    events::ProposalFinalized,
    state::{Proposal, ProposalState, Realm, Voter},
    utils::tally::evaluate_outcome,
};

/// Permissionless crank: anyone can finalize once voting has ended.
#[derive(Accounts)]
pub struct FinalizeProposal<'info> {
    pub caller: Signer<'info>,

    pub realm: Account<'info, Realm>,

    #[account(mut, has_one = realm)]
    pub proposal: Account<'info, Proposal>,

    /// The proposer's record, to release their open-proposal slot.
    #[account(
        mut,
        has_one = realm,
        seeds = [VOTER_SEED, realm.key().as_ref(), proposal.proposer.as_ref()],
        bump = proposer_voter.bump
    )]
    pub proposer_voter: Account<'info, Voter>,
}

pub fn handle_finalize_proposal(ctx: Context<FinalizeProposal>) -> Result<()> {
    let proposal = &mut ctx.accounts.proposal;
    require!(
        proposal.state == ProposalState::Active,
        VoteError::InvalidState
    );
    let now = Clock::get()?.unix_timestamp;
    require!(now >= proposal.voting_ends_at, VoteError::VotingNotEnded);

    // Quorum and threshold come from the snapshot taken at creation, not from the realm.
    proposal.state = evaluate_outcome(
        proposal.yes_weight,
        proposal.no_weight,
        proposal.participating_raw,
        proposal.quorum_base,
        proposal.quorum_bps,
        proposal.pass_threshold_bps,
    )?;

    let voter = &mut ctx.accounts.proposer_voter;
    voter.active_proposals = voter
        .active_proposals
        .checked_sub(1)
        .ok_or(VoteError::Overflow)?;

    // Full tally in the event, so the result survives closing the proposal account.
    emit!(ProposalFinalized {
        proposal: proposal.key(),
        state: proposal.state,
        yes_weight: proposal.yes_weight,
        no_weight: proposal.no_weight,
        abstain_weight: proposal.abstain_weight,
        participating_raw: proposal.participating_raw,
        quorum_base: proposal.quorum_base,
        vote_count: proposal.vote_count,
    });
    Ok(())
}

use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::VoteError,
    events::ProposalCancelled,
    state::{Proposal, ProposalState, Realm, Voter},
    utils::validation::check_cancel,
};

#[derive(Accounts)]
pub struct CancelProposal<'info> {
    /// The proposer or the realm authority.
    pub signer: Signer<'info>,

    pub realm: Account<'info, Realm>,

    #[account(mut, has_one = realm)]
    pub proposal: Account<'info, Proposal>,

    #[account(
        mut,
        has_one = realm,
        seeds = [VOTER_SEED, realm.key().as_ref(), proposal.proposer.as_ref()],
        bump = proposer_voter.bump
    )]
    pub proposer_voter: Account<'info, Voter>,
}

pub fn handle_cancel_proposal(ctx: Context<CancelProposal>) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let proposal = &mut ctx.accounts.proposal;
    let now = Clock::get()?.unix_timestamp;

    check_cancel(
        proposal.state,
        signer == proposal.proposer,
        signer == ctx.accounts.realm.authority,
        proposal.vote_count,
        now,
        proposal.voting_ends_at,
    )?;

    proposal.state = ProposalState::Cancelled;

    // Votes already cast keep their tokens locked until the original end time (accepted limit).
    let voter = &mut ctx.accounts.proposer_voter;
    voter.active_proposals = voter
        .active_proposals
        .checked_sub(1)
        .ok_or(VoteError::Overflow)?;

    emit!(ProposalCancelled {
        proposal: proposal.key(),
        cancelled_by: signer,
    });
    Ok(())
}

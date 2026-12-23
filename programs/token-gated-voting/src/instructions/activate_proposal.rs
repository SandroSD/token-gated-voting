use anchor_lang::prelude::*;

use crate::{
    error::VoteError,
    events::ProposalActivated,
    state::{Proposal, ProposalState, Realm},
};

#[derive(Accounts)]
pub struct ActivateProposal<'info> {
    pub proposer: Signer<'info>,

    pub realm: Account<'info, Realm>,

    #[account(
        mut,
        has_one = realm,
        constraint = proposal.proposer == proposer.key() @ VoteError::Unauthorized
    )]
    pub proposal: Account<'info, Proposal>,
}

pub fn handle_activate_proposal(ctx: Context<ActivateProposal>) -> Result<()> {
    let proposal = &mut ctx.accounts.proposal;
    require!(
        proposal.state == ProposalState::Draft,
        VoteError::InvalidState
    );
    // Nothing deposited means nobody could ever vote or reach quorum.
    require!(ctx.accounts.realm.total_deposited > 0, VoteError::NoWeight);

    let now = Clock::get()?.unix_timestamp;
    let ends_at = now
        .checked_add(proposal.voting_secs)
        .ok_or(VoteError::Overflow)?;

    proposal.state = ProposalState::Active;
    proposal.voting_starts_at = now;
    proposal.voting_ends_at = ends_at;
    // Quorum is measured against what was deposited at this moment.
    proposal.quorum_base = ctx.accounts.realm.total_deposited;

    emit!(ProposalActivated {
        proposal: proposal.key(),
        voting_starts_at: now,
        voting_ends_at: ends_at,
        quorum_base: proposal.quorum_base,
    });
    Ok(())
}

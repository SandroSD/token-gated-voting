use anchor_lang::prelude::*;

use crate::{
    error::VoteError, events::ProposalClosed, state::Proposal, utils::validation::check_terminal,
};

#[derive(Accounts)]
pub struct CloseProposal<'info> {
    /// Receives the rent. Must be the proposer.
    #[account(mut)]
    pub proposer: Signer<'info>,

    #[account(mut, close = proposer, has_one = proposer @ VoteError::Unauthorized)]
    pub proposal: Account<'info, Proposal>,
}

pub fn handle_close_proposal(ctx: Context<CloseProposal>) -> Result<()> {
    check_terminal(ctx.accounts.proposal.state)?;
    // Proposal ids come from a counter that only grows, so a closed address is never reused.
    emit!(ProposalClosed {
        proposal: ctx.accounts.proposal.key(),
        proposer: ctx.accounts.proposer.key(),
    });
    Ok(())
}

use anchor_lang::prelude::*;

use crate::{
    error::VoteError,
    state::{Proposal, VoteRecord},
    utils::validation::check_terminal,
};

#[derive(Accounts)]
pub struct CloseVoteRecord<'info> {
    /// Receives the rent. Must be the voter the record belongs to.
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        close = owner,
        constraint = vote_record.voter == owner.key() @ VoteError::Unauthorized
    )]
    pub vote_record: Account<'info, VoteRecord>,

    /// CHECK: pinned to the record's proposal. It may already be closed, so it is read by hand.
    #[account(address = vote_record.proposal @ VoteError::InvalidState)]
    pub proposal: UncheckedAccount<'info>,
}

pub fn handle_close_vote_record(ctx: Context<CloseVoteRecord>) -> Result<()> {
    let info = ctx.accounts.proposal.to_account_info();
    // A closed account is owned by the system program again. The proposal address is a PDA that
    // only this program can create, so a system-owned address here means "closed", never "fake".
    if *info.owner == anchor_lang::system_program::ID {
        return Ok(());
    }
    // Read the account by hand: the owner must be this program and the discriminator must match.
    require_keys_eq!(*info.owner, crate::ID, VoteError::InvalidState);
    let data = info.try_borrow_data()?;
    let proposal = Proposal::try_deserialize(&mut &data[..])?;
    check_terminal(proposal.state)?;
    Ok(())
}

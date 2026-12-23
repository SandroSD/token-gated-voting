use anchor_lang::prelude::*;
use anchor_spl::token_interface::TokenAccount;

use crate::{
    constants::*,
    events::VoterCreated,
    state::{Realm, Voter},
    utils::membership::{check_membership, BadgeView},
};

#[derive(Accounts)]
pub struct CreateVoter<'info> {
    /// Pays rent and owns the voter record.
    #[account(mut)]
    pub owner: Signer<'info>,

    pub realm: Account<'info, Realm>,

    #[account(
        init,
        payer = owner,
        space = 8 + Voter::INIT_SPACE,
        seeds = [VOTER_SEED, realm.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub voter: Account<'info, Voter>,

    /// Badge account of `owner`. Needed only when the realm has a membership gate.
    pub member_badge: Option<InterfaceAccount<'info, TokenAccount>>,

    pub system_program: Program<'info, System>,
}

pub fn handle_create_voter(ctx: Context<CreateVoter>) -> Result<()> {
    let badge = ctx.accounts.member_badge.as_ref().map(|b| BadgeView {
        mint: b.mint,
        owner: b.owner,
        amount: b.amount,
    });
    check_membership(
        ctx.accounts.realm.membership_mint,
        ctx.accounts.owner.key(),
        badge,
    )?;

    let voter = &mut ctx.accounts.voter;
    voter.realm = ctx.accounts.realm.key();
    voter.owner = ctx.accounts.owner.key();
    voter.delegate = None;
    voter.deposited = 0;
    voter.lock_until = 0;
    voter.last_deposit_at = 0;
    voter.active_proposals = 0;
    voter.votes_cast = 0;
    voter.bump = ctx.bumps.voter;
    voter.reserved = [0u8; 32];

    emit!(VoterCreated {
        realm: ctx.accounts.realm.key(),
        owner: ctx.accounts.owner.key(),
    });
    Ok(())
}

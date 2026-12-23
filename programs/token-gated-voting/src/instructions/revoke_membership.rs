use anchor_lang::prelude::*;
use anchor_spl::{
    token_2022::Token2022,
    token_interface::{burn, Burn, Mint, TokenAccount},
};

use crate::{
    constants::*, error::VoteError, events::MemberRevoked, state::Realm,
    utils::membership::check_revoke,
};

#[derive(Accounts)]
pub struct RevokeMembership<'info> {
    pub authority: Signer<'info>,

    #[account(has_one = authority @ VoteError::Unauthorized)]
    pub realm: Account<'info, Realm>,

    #[account(mut, address = realm.membership_mint @ VoteError::WrongMint)]
    pub membership_mint: InterfaceAccount<'info, Mint>,

    /// CHECK: only used as the expected owner of the badge account.
    pub member: UncheckedAccount<'info>,

    #[account(
        mut,
        token::mint = membership_mint,
        token::authority = member,
        token::token_program = token_program
    )]
    pub member_badge: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Program<'info, Token2022>,
}

pub fn handle_revoke_membership(ctx: Context<RevokeMembership>) -> Result<()> {
    let amount = ctx.accounts.member_badge.amount;
    check_revoke(amount)?;

    // The realm is the permanent delegate of the badge mint, so it can burn from any holder.
    let realm = &ctx.accounts.realm;
    let bump = [realm.bump];
    let seeds: &[&[u8]] = &[
        REALM_SEED,
        realm.authority.as_ref(),
        realm.name.as_bytes(),
        &bump,
    ];
    let signer = [seeds];
    let cpi_accounts = Burn {
        mint: ctx.accounts.membership_mint.to_account_info(),
        from: ctx.accounts.member_badge.to_account_info(),
        authority: ctx.accounts.realm.to_account_info(),
    };
    let cpi_ctx =
        CpiContext::new_with_signer(ctx.accounts.token_program.key(), cpi_accounts, &signer);
    burn(cpi_ctx, amount)?;

    emit!(MemberRevoked {
        realm: ctx.accounts.realm.key(),
        member: ctx.accounts.member.key(),
    });
    Ok(())
}

use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::{
    constants::*,
    error::VoteError,
    events::Withdrawn,
    state::{Realm, Voter},
    utils::validation::check_withdraw,
};

#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub owner: Signer<'info>,

    #[account(mut)]
    pub realm: Account<'info, Realm>,

    #[account(
        mut,
        seeds = [VOTER_SEED, realm.key().as_ref(), owner.key().as_ref()],
        bump = voter.bump
    )]
    pub voter: Account<'info, Voter>,

    #[account(address = realm.governance_mint @ VoteError::WrongMint)]
    pub governance_mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        seeds = [VAULT_SEED, realm.key().as_ref()],
        bump = realm.vault_bump
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = governance_mint,
        token::authority = owner,
        token::token_program = token_program
    )]
    pub owner_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(address = realm.governance_token_program @ VoteError::WrongMint)]
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    check_withdraw(
        ctx.accounts.voter.deposited,
        amount,
        now,
        ctx.accounts.voter.lock_until,
        ctx.accounts.voter.active_proposals,
    )?;

    // Effects first, then the token transfer (checks-effects-interactions).
    let voter = &mut ctx.accounts.voter;
    voter.deposited = voter
        .deposited
        .checked_sub(amount)
        .ok_or(VoteError::Overflow)?;

    let realm = &mut ctx.accounts.realm;
    realm.total_deposited = realm
        .total_deposited
        .checked_sub(amount)
        .ok_or(VoteError::Overflow)?;
    let total_deposited = realm.total_deposited;

    // The vault is owned by the realm PDA, so the realm signs with its own seeds.
    let authority_key = realm.authority;
    let name = realm.name.clone();
    let bump = [realm.bump];
    let signer_seeds: &[&[u8]] = &[REALM_SEED, authority_key.as_ref(), name.as_bytes(), &bump];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.vault.to_account_info(),
        mint: ctx.accounts.governance_mint.to_account_info(),
        to: ctx.accounts.owner_token_account.to_account_info(),
        authority: ctx.accounts.realm.to_account_info(),
    };
    let signer = [signer_seeds];
    let cpi_ctx =
        CpiContext::new_with_signer(ctx.accounts.token_program.key(), cpi_accounts, &signer);
    transfer_checked(cpi_ctx, amount, ctx.accounts.governance_mint.decimals)?;

    emit!(Withdrawn {
        realm: ctx.accounts.realm.key(),
        owner: ctx.accounts.owner.key(),
        amount,
        total_deposited,
    });
    Ok(())
}

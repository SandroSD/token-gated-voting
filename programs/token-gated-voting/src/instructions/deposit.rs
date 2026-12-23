use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    transfer_checked, Mint, TokenAccount, TokenInterface, TransferChecked,
};

use crate::{
    constants::*,
    error::VoteError,
    events::Deposited,
    state::{Realm, Voter},
};

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(mut)]
    pub realm: Account<'info, Realm>,

    /// The seeds include the signer, so nobody can deposit into someone else's record.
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

pub fn handle_deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
    require!(amount > 0, VoteError::ZeroAmount);

    let balance_before = ctx.accounts.vault.amount;

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.owner_token_account.to_account_info(),
        mint: ctx.accounts.governance_mint.to_account_info(),
        to: ctx.accounts.vault.to_account_info(),
        authority: ctx.accounts.owner.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(ctx.accounts.token_program.key(), cpi_accounts);
    transfer_checked(cpi_ctx, amount, ctx.accounts.governance_mint.decimals)?;

    // Credit what the vault really received (differs from `amount` for fee-on-transfer mints).
    ctx.accounts.vault.reload()?;
    let received = ctx
        .accounts
        .vault
        .amount
        .checked_sub(balance_before)
        .ok_or(VoteError::Overflow)?;

    let now = Clock::get()?.unix_timestamp;

    let voter = &mut ctx.accounts.voter;
    voter.deposited = voter
        .deposited
        .checked_add(received)
        .ok_or(VoteError::Overflow)?;
    // A deposit made after a proposal opens cannot vote on it (plan section 0, quorum gap fix).
    voter.last_deposit_at = now;

    let realm = &mut ctx.accounts.realm;
    realm.total_deposited = realm
        .total_deposited
        .checked_add(received)
        .ok_or(VoteError::Overflow)?;

    emit!(Deposited {
        realm: realm.key(),
        owner: ctx.accounts.owner.key(),
        amount: received,
        total_deposited: realm.total_deposited,
    });
    Ok(())
}

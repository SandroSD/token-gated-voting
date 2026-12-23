use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::{
    error::VoteError,
    events::MembershipGateEnabled,
    state::Realm,
    utils::{
        extensions::{read_extension_types, read_permanent_delegate},
        membership::check_badge_mint,
    },
};

use anchor_spl::token_2022::spl_token_2022::extension::ExtensionType;

#[derive(Accounts)]
pub struct EnableMembershipGate<'info> {
    pub authority: Signer<'info>,

    #[account(mut, has_one = authority @ VoteError::Unauthorized)]
    pub realm: Account<'info, Realm>,

    /// The badge mint. It must belong to the Token-2022 program because it needs extensions.
    #[account(
        constraint = *membership_mint.to_account_info().owner
            == anchor_spl::token_2022::spl_token_2022::id() @ VoteError::WrongMint
    )]
    pub membership_mint: InterfaceAccount<'info, Mint>,
}

pub fn handle_enable_membership_gate(ctx: Context<EnableMembershipGate>) -> Result<()> {
    // The gate is set once. Changing it later would need its own rules.
    require!(
        ctx.accounts.realm.membership_mint == Pubkey::default(),
        VoteError::InvalidState
    );

    let realm_key = ctx.accounts.realm.key();
    let mint_info = ctx.accounts.membership_mint.to_account_info();
    let extensions = read_extension_types(&mint_info)?;
    let permanent_delegate = if extensions.contains(&ExtensionType::PermanentDelegate) {
        read_permanent_delegate(&mint_info)?
    } else {
        None
    };
    let mint = &ctx.accounts.membership_mint;
    check_badge_mint(
        mint.decimals,
        mint.supply,
        Option::<Pubkey>::from(mint.mint_authority),
        &extensions,
        permanent_delegate,
        realm_key,
    )?;

    ctx.accounts.realm.membership_mint = ctx.accounts.membership_mint.key();
    emit!(MembershipGateEnabled {
        realm: realm_key,
        membership_mint: ctx.accounts.membership_mint.key(),
    });
    Ok(())
}

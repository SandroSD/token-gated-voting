use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::{
    constants::*,
    error::VoteError,
    events::RealmCreated,
    state::Realm,
    utils::{
        extensions::{check_governance_extensions, read_extension_types},
        validation::{validate_realm_name, validate_realm_params},
    },
};

/// Arguments grouped in one struct so the PDA seeds can read `args.name`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitializeRealmArgs {
    pub name: String,
    pub min_weight_to_propose: u64,
    pub min_voting_secs: i64,
    pub max_voting_secs: i64,
    pub quorum_bps: u16,
    pub pass_threshold_bps: u16,
    pub max_active_proposals: u8,
}

#[derive(Accounts)]
#[instruction(args: InitializeRealmArgs)]
pub struct InitializeRealm<'info> {
    /// Pays rent for the realm and the vault, and becomes the realm authority.
    #[account(mut)]
    pub authority: Signer<'info>,

    /// Governance token. Must belong to the token program passed below.
    #[account(
        constraint = *governance_mint.to_account_info().owner == token_program.key()
            @ VoteError::WrongMint
    )]
    pub governance_mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = authority,
        space = 8 + Realm::INIT_SPACE,
        seeds = [REALM_SEED, authority.key().as_ref(), args.name.as_bytes()],
        bump
    )]
    pub realm: Account<'info, Realm>,

    /// Holds every deposit. Its owner is the realm PDA, so only this program can move funds.
    #[account(
        init,
        payer = authority,
        seeds = [VAULT_SEED, realm.key().as_ref()],
        bump,
        token::mint = governance_mint,
        token::authority = realm,
        token::token_program = token_program
    )]
    pub vault: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_realm(
    ctx: Context<InitializeRealm>,
    args: InitializeRealmArgs,
) -> Result<()> {
    validate_realm_name(&args.name)?;
    validate_realm_params(
        args.min_voting_secs,
        args.max_voting_secs,
        args.quorum_bps,
        args.pass_threshold_bps,
    )?;

    // Reject governance mints whose extensions would break deposit accounting or let a third
    // party move vault funds.
    let extensions = read_extension_types(&ctx.accounts.governance_mint.to_account_info())?;
    check_governance_extensions(&extensions)?;

    let realm_key = ctx.accounts.realm.key();
    let realm = &mut ctx.accounts.realm;
    realm.authority = ctx.accounts.authority.key();
    realm.governance_mint = ctx.accounts.governance_mint.key();
    realm.governance_token_program = ctx.accounts.token_program.key();
    // Default pubkey means "no membership gate". The gate is added in the Token-2022 step.
    realm.membership_mint = Pubkey::default();
    realm.min_weight_to_propose = args.min_weight_to_propose;
    realm.min_voting_secs = args.min_voting_secs;
    realm.max_voting_secs = args.max_voting_secs;
    realm.quorum_bps = args.quorum_bps;
    realm.pass_threshold_bps = args.pass_threshold_bps;
    realm.max_active_proposals = args.max_active_proposals;
    realm.proposal_count = 0;
    realm.total_deposited = 0;
    realm.bump = ctx.bumps.realm;
    realm.vault_bump = ctx.bumps.vault;
    realm.reserved = [0u8; 64];
    realm.name = args.name;

    emit!(RealmCreated {
        realm: realm_key,
        authority: ctx.accounts.authority.key(),
        governance_mint: ctx.accounts.governance_mint.key(),
        quorum_bps: args.quorum_bps,
        pass_threshold_bps: args.pass_threshold_bps,
    });
    Ok(())
}

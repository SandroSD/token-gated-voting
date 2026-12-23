pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;
pub mod utils;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("9gihpHLJdJciDwZ8hS9Mp8RFih6Ks3GSJdKeNoszT3Hs");

#[program]
pub mod token_gated_voting {
    use super::*;

    pub fn initialize_realm(
        ctx: Context<InitializeRealm>,
        args: InitializeRealmArgs,
    ) -> Result<()> {
        crate::instructions::initialize_realm::handle_initialize_realm(ctx, args)
    }

    pub fn create_voter(ctx: Context<CreateVoter>) -> Result<()> {
        crate::instructions::create_voter::handle_create_voter(ctx)
    }

    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        crate::instructions::deposit::handle_deposit(ctx, amount)
    }

    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        crate::instructions::withdraw::handle_withdraw(ctx, amount)
    }

    pub fn create_proposal(
        ctx: Context<CreateProposal>,
        title: String,
        description_uri: String,
        description_hash: [u8; 32],
        voting_secs: i64,
        weight_mode: WeightMode,
    ) -> Result<()> {
        crate::instructions::create_proposal::handle_create_proposal(
            ctx,
            title,
            description_uri,
            description_hash,
            voting_secs,
            weight_mode,
        )
    }

    pub fn activate_proposal(ctx: Context<ActivateProposal>) -> Result<()> {
        crate::instructions::activate_proposal::handle_activate_proposal(ctx)
    }

    pub fn cast_vote(ctx: Context<CastVote>, choice: VoteChoice) -> Result<()> {
        crate::instructions::cast_vote::handle_cast_vote(ctx, choice)
    }

    pub fn finalize_proposal(ctx: Context<FinalizeProposal>) -> Result<()> {
        crate::instructions::finalize_proposal::handle_finalize_proposal(ctx)
    }

    pub fn cancel_proposal(ctx: Context<CancelProposal>) -> Result<()> {
        crate::instructions::cancel_proposal::handle_cancel_proposal(ctx)
    }

    pub fn enable_membership_gate(ctx: Context<EnableMembershipGate>) -> Result<()> {
        crate::instructions::enable_membership_gate::handle_enable_membership_gate(ctx)
    }

    pub fn issue_membership(ctx: Context<IssueMembership>) -> Result<()> {
        crate::instructions::issue_membership::handle_issue_membership(ctx)
    }

    pub fn revoke_membership(ctx: Context<RevokeMembership>) -> Result<()> {
        crate::instructions::revoke_membership::handle_revoke_membership(ctx)
    }

    pub fn close_vote_record(ctx: Context<CloseVoteRecord>) -> Result<()> {
        crate::instructions::close_vote_record::handle_close_vote_record(ctx)
    }

    pub fn close_proposal(ctx: Context<CloseProposal>) -> Result<()> {
        crate::instructions::close_proposal::handle_close_proposal(ctx)
    }
}

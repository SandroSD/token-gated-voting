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
}

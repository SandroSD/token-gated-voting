use anchor_lang::prelude::*;
use anchor_spl::token_interface::TokenAccount;

use crate::{
    constants::*,
    error::VoteError,
    events::VoteCast,
    state::{Proposal, Realm, VoteChoice, VoteRecord, Voter},
    utils::{
        math::vote_weight,
        membership::{check_membership, BadgeView},
        validation::check_can_vote,
    },
};

#[derive(Accounts)]
pub struct CastVote<'info> {
    /// The voter's owner or their delegate. Pays rent for the vote record.
    #[account(mut)]
    pub signer: Signer<'info>,

    pub realm: Account<'info, Realm>,

    /// The seeds use the owner stored in the record, so a delegate can sign for it.
    #[account(
        mut,
        has_one = realm,
        seeds = [VOTER_SEED, realm.key().as_ref(), voter.owner.as_ref()],
        bump = voter.bump
    )]
    pub voter: Account<'info, Voter>,

    #[account(mut, has_one = realm)]
    pub proposal: Account<'info, Proposal>,

    /// One record per (proposal, owner). A second `init` fails: that is the duplicate-vote guard,
    /// and it also stops an owner and their delegate from voting twice.
    #[account(
        init,
        payer = signer,
        space = 8 + VoteRecord::INIT_SPACE,
        seeds = [VOTE_SEED, proposal.key().as_ref(), voter.owner.as_ref()],
        bump
    )]
    pub vote_record: Account<'info, VoteRecord>,

    /// Badge account of the voter's owner. Needed only when the realm has a membership gate.
    pub member_badge: Option<InterfaceAccount<'info, TokenAccount>>,

    pub system_program: Program<'info, System>,
}

pub fn handle_cast_vote(ctx: Context<CastVote>, choice: VoteChoice) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let voter = &mut ctx.accounts.voter;
    let proposal = &mut ctx.accounts.proposal;

    require!(
        signer == voter.owner || voter.delegate == Some(signer),
        VoteError::Unauthorized
    );

    // A revoked member keeps the right to withdraw, but no longer votes.
    let badge = ctx.accounts.member_badge.as_ref().map(|b| BadgeView {
        mint: b.mint,
        owner: b.owner,
        amount: b.amount,
    });
    check_membership(ctx.accounts.realm.membership_mint, voter.owner, badge)?;

    let now = Clock::get()?.unix_timestamp;
    check_can_vote(
        proposal.state,
        now,
        proposal.voting_starts_at,
        proposal.voting_ends_at,
        voter.last_deposit_at,
        voter.deposited,
    )?;

    let raw_amount = voter.deposited;
    let weight = vote_weight(proposal.weight_mode, raw_amount);
    // Quadratic weight of a tiny deposit can round down to zero.
    require!(weight > 0, VoteError::NoWeight);
    let weight_wide = u128::from(weight);

    match choice {
        VoteChoice::Yes => {
            proposal.yes_weight = proposal
                .yes_weight
                .checked_add(weight_wide)
                .ok_or(VoteError::Overflow)?;
        }
        VoteChoice::No => {
            proposal.no_weight = proposal
                .no_weight
                .checked_add(weight_wide)
                .ok_or(VoteError::Overflow)?;
        }
        VoteChoice::Abstain => {
            proposal.abstain_weight = proposal
                .abstain_weight
                .checked_add(weight_wide)
                .ok_or(VoteError::Overflow)?;
        }
    }
    // Quorum counts raw tokens, whatever the weight mode.
    proposal.participating_raw = proposal
        .participating_raw
        .checked_add(raw_amount)
        .ok_or(VoteError::Overflow)?;
    proposal.vote_count = proposal
        .vote_count
        .checked_add(1)
        .ok_or(VoteError::Overflow)?;

    // Tokens stay locked until voting ends, so the same tokens cannot vote from another wallet.
    voter.lock_until = voter.lock_until.max(proposal.voting_ends_at);
    voter.votes_cast = voter.votes_cast.checked_add(1).ok_or(VoteError::Overflow)?;

    let record = &mut ctx.accounts.vote_record;
    record.proposal = proposal.key();
    record.voter = voter.owner;
    record.choice = choice;
    record.raw_amount = raw_amount;
    record.weight = weight;
    record.voted_at = now;
    record.change_count = 0;
    record.bump = ctx.bumps.vote_record;
    record.reserved = [0u8; 16];

    emit!(VoteCast {
        proposal: proposal.key(),
        voter: voter.owner,
        choice,
        raw_amount,
        weight,
    });
    Ok(())
}

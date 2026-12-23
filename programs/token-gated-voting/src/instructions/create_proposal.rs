use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::VoteError,
    events::ProposalCreated,
    state::{Proposal, ProposalState, Realm, Voter, WeightMode},
    utils::validation::validate_proposal_input,
};

#[derive(Accounts)]
pub struct CreateProposal<'info> {
    /// Pays rent for the proposal and becomes its proposer.
    #[account(mut)]
    pub proposer: Signer<'info>,

    #[account(mut)]
    pub realm: Account<'info, Realm>,

    #[account(
        mut,
        seeds = [VOTER_SEED, realm.key().as_ref(), proposer.key().as_ref()],
        bump = voter.bump
    )]
    pub voter: Account<'info, Voter>,

    /// The id is the realm's running counter, so proposals can be listed by deriving 0..count.
    #[account(
        init,
        payer = proposer,
        space = 8 + Proposal::INIT_SPACE,
        seeds = [PROPOSAL_SEED, realm.key().as_ref(), realm.proposal_count.to_le_bytes().as_ref()],
        bump
    )]
    pub proposal: Account<'info, Proposal>,

    pub system_program: Program<'info, System>,
}

pub fn handle_create_proposal(
    ctx: Context<CreateProposal>,
    title: String,
    description_uri: String,
    description_hash: [u8; 32],
    voting_secs: i64,
    weight_mode: WeightMode,
) -> Result<()> {
    let realm = &mut ctx.accounts.realm;
    let voter = &mut ctx.accounts.voter;

    validate_proposal_input(
        &title,
        &description_uri,
        voting_secs,
        realm.min_voting_secs,
        realm.max_voting_secs,
    )?;
    require!(
        voter.deposited >= realm.min_weight_to_propose,
        VoteError::BelowProposalThreshold
    );
    require!(
        voter.active_proposals < realm.max_active_proposals,
        VoteError::TooManyActiveProposals
    );

    let now = Clock::get()?.unix_timestamp;
    let id = realm.proposal_count;

    let proposal = &mut ctx.accounts.proposal;
    proposal.realm = realm.key();
    proposal.id = id;
    proposal.proposer = ctx.accounts.proposer.key();
    proposal.title = title;
    proposal.description_uri = description_uri;
    proposal.description_hash = description_hash;
    proposal.state = ProposalState::Draft;
    proposal.weight_mode = weight_mode;
    proposal.created_at = now;
    proposal.voting_secs = voting_secs;
    // Set when the proposal is activated.
    proposal.voting_starts_at = 0;
    proposal.voting_ends_at = 0;
    // Snapshot: later realm changes cannot move the goalposts of this proposal.
    proposal.quorum_bps = realm.quorum_bps;
    proposal.pass_threshold_bps = realm.pass_threshold_bps;
    proposal.quorum_base = 0;
    proposal.yes_weight = 0;
    proposal.no_weight = 0;
    proposal.abstain_weight = 0;
    proposal.participating_raw = 0;
    proposal.vote_count = 0;
    proposal.bump = ctx.bumps.proposal;
    proposal.reserved = [0u8; 32];

    realm.proposal_count = realm
        .proposal_count
        .checked_add(1)
        .ok_or(VoteError::Overflow)?;
    // Counts the proposer's own open proposals (Draft or Active). It also blocks withdrawals.
    voter.active_proposals = voter
        .active_proposals
        .checked_add(1)
        .ok_or(VoteError::Overflow)?;

    emit!(ProposalCreated {
        realm: realm.key(),
        proposal: proposal.key(),
        id,
        proposer: ctx.accounts.proposer.key(),
        weight_mode,
    });
    Ok(())
}

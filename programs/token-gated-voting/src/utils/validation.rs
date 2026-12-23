//! Pure validation helpers. They return `VoteError` directly (not the Anchor `Result`)
//! so they are unit-testable without a validator and reusable by `update_realm_config`.

use crate::constants::{
    MAX_BPS, MAX_REALM_NAME_LEN, MAX_TITLE_LEN, MAX_URI_LEN, MIN_PASS_THRESHOLD_BPS,
};
use crate::error::VoteError;
use crate::state::ProposalState;

/// The name is used as a PDA seed, so its length is measured in bytes (UTF-8).
pub fn validate_realm_name(name: &str) -> Result<(), VoteError> {
    if name.len() > MAX_REALM_NAME_LEN {
        return Err(VoteError::StringTooLong);
    }
    Ok(())
}

/// Plan section 8, instruction #1: bps <= 10_000, threshold >= 5_000, 0 < min <= max secs.
pub fn validate_realm_params(
    min_voting_secs: i64,
    max_voting_secs: i64,
    quorum_bps: u16,
    pass_threshold_bps: u16,
) -> Result<(), VoteError> {
    if quorum_bps > MAX_BPS {
        return Err(VoteError::InvalidBps);
    }
    if !(MIN_PASS_THRESHOLD_BPS..=MAX_BPS).contains(&pass_threshold_bps) {
        return Err(VoteError::InvalidBps);
    }
    if min_voting_secs <= 0 || min_voting_secs > max_voting_secs {
        return Err(VoteError::InvalidDuration);
    }
    Ok(())
}

/// Plan section 8, instruction #5: title 1..=64 bytes, uri <= 128 bytes, duration inside the
/// realm range. An empty title also returns StringTooLong: the approved error list has no
/// dedicated variant for it.
pub fn validate_proposal_input(
    title: &str,
    description_uri: &str,
    voting_secs: i64,
    min_voting_secs: i64,
    max_voting_secs: i64,
) -> Result<(), VoteError> {
    if title.is_empty() || title.len() > MAX_TITLE_LEN {
        return Err(VoteError::StringTooLong);
    }
    if description_uri.len() > MAX_URI_LEN {
        return Err(VoteError::StringTooLong);
    }
    if !(min_voting_secs..=max_voting_secs).contains(&voting_secs) {
        return Err(VoteError::InvalidDuration);
    }
    Ok(())
}

/// Plan section 8, instruction #7. The voting window is [starts_at, ends_at): a vote exactly at
/// `ends_at` is too late. Order: InvalidState, VotingNotStarted, VotingEnded, DepositTooLate, NoWeight.
pub fn check_can_vote(
    state: ProposalState,
    now: i64,
    voting_starts_at: i64,
    voting_ends_at: i64,
    last_deposit_at: i64,
    deposited: u64,
) -> Result<(), VoteError> {
    if state != ProposalState::Active {
        return Err(VoteError::InvalidState);
    }
    if now < voting_starts_at {
        return Err(VoteError::VotingNotStarted);
    }
    if now >= voting_ends_at {
        return Err(VoteError::VotingEnded);
    }
    // Quorum gap fix: tokens deposited after voting opened cannot vote on this proposal.
    if last_deposit_at > voting_starts_at {
        return Err(VoteError::DepositTooLate);
    }
    if deposited == 0 {
        return Err(VoteError::NoWeight);
    }
    Ok(())
}

/// Plan section 6 and instruction #10. Cancel is allowed from Draft or Active only.
/// - Draft: the proposer or the realm authority, any time.
/// - Active: the realm authority until `ends_at` (after that the proposal must be finalized);
///   the proposer only while nobody has voted.
/// If the signer is both proposer and authority, the authority rules apply.
pub fn check_cancel(
    state: ProposalState,
    is_proposer: bool,
    is_authority: bool,
    vote_count: u32,
    now: i64,
    voting_ends_at: i64,
) -> Result<(), VoteError> {
    if state != ProposalState::Draft && state != ProposalState::Active {
        return Err(VoteError::InvalidState);
    }
    if !is_proposer && !is_authority {
        return Err(VoteError::Unauthorized);
    }
    if state == ProposalState::Active {
        if now >= voting_ends_at {
            return Err(VoteError::VotingEnded);
        }
        if !is_authority && vote_count > 0 {
            return Err(VoteError::HasVotes);
        }
    }
    Ok(())
}

/// Plan section 8, instruction #4. Pure so the lock rules are unit-testable before any
/// proposal exists. Order matters: ZeroAmount, then InsufficientDeposit, then TokensLocked.
pub fn check_withdraw(
    deposited: u64,
    amount: u64,
    now: i64,
    lock_until: i64,
    active_proposals: u8,
) -> Result<(), VoteError> {
    if amount == 0 {
        return Err(VoteError::ZeroAmount);
    }
    if amount > deposited {
        return Err(VoteError::InsufficientDeposit);
    }
    if now < lock_until || active_proposals > 0 {
        return Err(VoteError::TokensLocked);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 86_400;

    #[test]
    fn name_length_is_measured_in_bytes() {
        assert!(validate_realm_name("").is_ok());
        assert!(validate_realm_name(&"a".repeat(32)).is_ok());
        assert!(matches!(
            validate_realm_name(&"a".repeat(33)),
            Err(VoteError::StringTooLong)
        ));
        // 16 two-byte characters = 32 bytes (ok); 17 = 34 bytes (too long).
        assert!(validate_realm_name(&"é".repeat(16)).is_ok());
        assert!(matches!(
            validate_realm_name(&"é".repeat(17)),
            Err(VoteError::StringTooLong)
        ));
    }

    #[test]
    fn valid_params_pass() {
        assert!(validate_realm_params(60, 7 * DAY, 2_000, 5_000).is_ok());
        // Boundaries: quorum 0 and 100%, threshold 50% and 100%, min == max.
        assert!(validate_realm_params(60, 60, 0, 5_000).is_ok());
        assert!(validate_realm_params(1, DAY, 10_000, 10_000).is_ok());
    }

    #[test]
    fn quorum_above_100_percent_is_rejected() {
        assert!(matches!(
            validate_realm_params(60, DAY, 10_001, 5_000),
            Err(VoteError::InvalidBps)
        ));
    }

    #[test]
    fn threshold_out_of_range_is_rejected() {
        assert!(matches!(
            validate_realm_params(60, DAY, 2_000, 4_999),
            Err(VoteError::InvalidBps)
        ));
        assert!(matches!(
            validate_realm_params(60, DAY, 2_000, 10_001),
            Err(VoteError::InvalidBps)
        ));
    }

    #[test]
    fn bad_durations_are_rejected() {
        for (min, max) in [(0, DAY), (-5, DAY), (DAY + 1, DAY)] {
            assert!(
                matches!(
                    validate_realm_params(min, max, 2_000, 5_000),
                    Err(VoteError::InvalidDuration)
                ),
                "min={min} max={max}"
            );
        }
    }

    #[test]
    fn withdraw_rejects_zero_and_excess() {
        assert!(matches!(
            check_withdraw(100, 0, 10, 0, 0),
            Err(VoteError::ZeroAmount)
        ));
        assert!(matches!(
            check_withdraw(100, 101, 10, 0, 0),
            Err(VoteError::InsufficientDeposit)
        ));
        // Amount checks win over lock checks.
        assert!(matches!(
            check_withdraw(100, 101, 10, 999, 3),
            Err(VoteError::InsufficientDeposit)
        ));
    }

    #[test]
    fn withdraw_is_blocked_while_time_locked() {
        assert!(matches!(
            check_withdraw(100, 50, 99, 100, 0),
            Err(VoteError::TokensLocked)
        ));
    }

    #[test]
    fn withdraw_is_blocked_while_proposals_are_active() {
        assert!(matches!(
            check_withdraw(100, 50, 1_000, 100, 1),
            Err(VoteError::TokensLocked)
        ));
    }

    #[test]
    fn withdraw_allowed_at_exact_unlock_time_and_for_full_balance() {
        assert!(check_withdraw(100, 50, 100, 100, 0).is_ok());
        assert!(check_withdraw(100, 100, 100, 100, 0).is_ok());
    }

    #[test]
    fn proposal_text_limits() {
        let ok = |t: &str, u: &str| validate_proposal_input(t, u, 100, 60, 1_000);
        assert!(ok("a", "").is_ok());
        assert!(ok(&"t".repeat(64), &"u".repeat(128)).is_ok());
        assert!(matches!(ok("", ""), Err(VoteError::StringTooLong)));
        assert!(matches!(
            ok(&"t".repeat(65), ""),
            Err(VoteError::StringTooLong)
        ));
        assert!(matches!(
            ok("a", &"u".repeat(129)),
            Err(VoteError::StringTooLong)
        ));
    }

    #[test]
    fn proposal_duration_must_fit_the_realm_range() {
        let run = |secs: i64| validate_proposal_input("a", "", secs, 60, 1_000);
        assert!(run(60).is_ok());
        assert!(run(1_000).is_ok());
        assert!(matches!(run(59), Err(VoteError::InvalidDuration)));
        assert!(matches!(run(1_001), Err(VoteError::InvalidDuration)));
        assert!(matches!(run(-1), Err(VoteError::InvalidDuration)));
    }

    // ---- check_can_vote ----
    const START: i64 = 1_000;
    const END: i64 = 2_000;

    fn vote(
        state: ProposalState,
        now: i64,
        last_deposit: i64,
        deposited: u64,
    ) -> Result<(), VoteError> {
        check_can_vote(state, now, START, END, last_deposit, deposited)
    }

    #[test]
    fn vote_allowed_inside_the_window() {
        assert!(vote(ProposalState::Active, START, 0, 10).is_ok());
        assert!(vote(ProposalState::Active, END - 1, START, 10).is_ok());
    }

    #[test]
    fn vote_needs_an_active_proposal() {
        for state in [
            ProposalState::Draft,
            ProposalState::Succeeded,
            ProposalState::Defeated,
            ProposalState::Cancelled,
        ] {
            assert!(matches!(
                vote(state, 1_500, 0, 10),
                Err(VoteError::InvalidState)
            ));
        }
    }

    #[test]
    fn vote_window_is_half_open() {
        assert!(matches!(
            vote(ProposalState::Active, START - 1, 0, 10),
            Err(VoteError::VotingNotStarted)
        ));
        assert!(matches!(
            vote(ProposalState::Active, END, 0, 10),
            Err(VoteError::VotingEnded)
        ));
        assert!(matches!(
            vote(ProposalState::Active, END + 500, 0, 10),
            Err(VoteError::VotingEnded)
        ));
    }

    #[test]
    fn late_deposits_cannot_vote() {
        assert!(matches!(
            vote(ProposalState::Active, 1_500, START + 1, 10),
            Err(VoteError::DepositTooLate)
        ));
        // A deposit in the same second voting opened still counts.
        assert!(vote(ProposalState::Active, 1_500, START, 10).is_ok());
    }

    #[test]
    fn empty_deposit_has_no_weight() {
        assert!(matches!(
            vote(ProposalState::Active, 1_500, 0, 0),
            Err(VoteError::NoWeight)
        ));
    }

    // ---- check_cancel ----
    #[test]
    fn cancel_draft_by_proposer_or_authority() {
        use ProposalState::Draft;
        assert!(check_cancel(Draft, true, false, 0, 10, 0).is_ok());
        assert!(check_cancel(Draft, false, true, 0, 10, 0).is_ok());
        assert!(matches!(
            check_cancel(Draft, false, false, 0, 10, 0),
            Err(VoteError::Unauthorized)
        ));
    }

    #[test]
    fn cancel_active_rules() {
        use ProposalState::Active;
        // Proposer: only while nobody voted.
        assert!(check_cancel(Active, true, false, 0, 1_500, END).is_ok());
        assert!(matches!(
            check_cancel(Active, true, false, 1, 1_500, END),
            Err(VoteError::HasVotes)
        ));
        // Authority: even with votes, but only before the end.
        assert!(check_cancel(Active, false, true, 5, 1_500, END).is_ok());
        assert!(matches!(
            check_cancel(Active, false, true, 5, END, END),
            Err(VoteError::VotingEnded)
        ));
        // Both roles: authority rules apply.
        assert!(check_cancel(Active, true, true, 5, 1_500, END).is_ok());
        // A stranger.
        assert!(matches!(
            check_cancel(Active, false, false, 0, 1_500, END),
            Err(VoteError::Unauthorized)
        ));
    }

    #[test]
    fn terminal_proposals_cannot_be_cancelled() {
        for state in [
            ProposalState::Succeeded,
            ProposalState::Defeated,
            ProposalState::Cancelled,
        ] {
            assert!(matches!(
                check_cancel(state, true, true, 0, 10, END),
                Err(VoteError::InvalidState)
            ));
        }
    }
}

/// Plan section 8, instructions #14 and #15. Only a finished proposal can be closed, or have its
/// vote records closed: Draft and Active are still in play.
pub fn check_terminal(state: ProposalState) -> Result<(), VoteError> {
    match state {
        ProposalState::Draft | ProposalState::Active => Err(VoteError::ProposalNotTerminal),
        ProposalState::Succeeded | ProposalState::Defeated | ProposalState::Cancelled => Ok(()),
    }
}

#[cfg(test)]
mod terminal_tests {
    use super::*;

    #[test]
    fn only_finished_proposals_are_terminal() {
        for state in [ProposalState::Draft, ProposalState::Active] {
            assert!(matches!(
                check_terminal(state),
                Err(VoteError::ProposalNotTerminal)
            ));
        }
        for state in [
            ProposalState::Succeeded,
            ProposalState::Defeated,
            ProposalState::Cancelled,
        ] {
            assert!(check_terminal(state).is_ok());
        }
    }
}

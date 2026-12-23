//! Pure validation helpers. They return `VoteError` directly (not the Anchor `Result`)
//! so they are unit-testable without a validator and reusable by `update_realm_config`.

use crate::constants::{MAX_BPS, MAX_REALM_NAME_LEN, MIN_PASS_THRESHOLD_BPS};
use crate::error::VoteError;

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
}

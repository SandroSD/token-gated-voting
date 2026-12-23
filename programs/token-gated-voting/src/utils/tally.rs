//! The rule that turns a tally into a result. Pure, so every edge case is a unit test.

use crate::error::VoteError;
use crate::state::ProposalState;
use crate::utils::math::meets_bps;

/// Plan section 5.
/// - Quorum counts raw tokens that took part (yes, no and abstain):
///   `participating_raw * 10_000 >= quorum_bps * quorum_base`.
/// - Pass needs `yes > no` and `yes * 10_000 >= pass_threshold_bps * (yes + no)`.
///   Abstain helps quorum but is not part of the ratio.
/// - A tie, or no yes/no votes at all, is Defeated.
pub fn evaluate_outcome(
    yes_weight: u128,
    no_weight: u128,
    participating_raw: u64,
    quorum_base: u64,
    quorum_bps: u16,
    pass_threshold_bps: u16,
) -> Result<ProposalState, VoteError> {
    let quorum_met = meets_bps(
        u128::from(participating_raw),
        u128::from(quorum_base),
        quorum_bps,
    )
    .ok_or(VoteError::Overflow)?;
    if !quorum_met || yes_weight <= no_weight {
        return Ok(ProposalState::Defeated);
    }

    let decided = yes_weight
        .checked_add(no_weight)
        .ok_or(VoteError::Overflow)?;
    let passed = meets_bps(yes_weight, decided, pass_threshold_bps).ok_or(VoteError::Overflow)?;
    Ok(if passed {
        ProposalState::Succeeded
    } else {
        ProposalState::Defeated
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use ProposalState::{Defeated, Succeeded};

    // quorum 40% of 10_000, threshold 50%.
    fn run(yes: u128, no: u128, participating: u64) -> Result<ProposalState, VoteError> {
        evaluate_outcome(yes, no, participating, 10_000, 4_000, 5_000)
    }

    #[test]
    fn quorum_is_inclusive_and_beats_a_unanimous_yes() {
        assert!(matches!(run(3_999, 0, 3_999), Ok(Defeated)));
        assert!(matches!(run(4_000, 0, 4_000), Ok(Succeeded)));
    }

    #[test]
    fn tie_and_empty_votes_are_defeated() {
        assert!(matches!(run(3_000, 3_000, 6_000), Ok(Defeated)));
        assert!(matches!(run(0, 0, 5_000), Ok(Defeated)));
    }

    #[test]
    fn simple_majority_passes() {
        assert!(matches!(run(6_000, 2_000, 8_000), Ok(Succeeded)));
        assert!(matches!(run(2_000, 6_000, 8_000), Ok(Defeated)));
    }

    #[test]
    fn supermajority_threshold_boundary() {
        // 66.67% threshold: 2 of 3 is just short, 667 of 1_000 is enough.
        let pass = |yes, no| evaluate_outcome(yes, no, 10_000, 10_000, 0, 6_667);
        assert!(matches!(pass(2, 1), Ok(Defeated)));
        assert!(matches!(pass(667, 333), Ok(Succeeded)));
    }

    #[test]
    fn abstain_counts_for_quorum_but_not_for_the_ratio() {
        // 1 yes and 5_000 abstain: quorum met by the abstentions, ratio is 100% yes.
        assert!(matches!(run(1, 0, 5_001), Ok(Succeeded)));
        // Without them the same vote misses quorum.
        assert!(matches!(run(1, 0, 1), Ok(Defeated)));
    }

    #[test]
    fn overflow_is_an_error_not_a_wrong_result() {
        assert!(matches!(
            evaluate_outcome(u128::MAX, 1, u64::MAX, 1, 0, 5_000),
            Err(VoteError::Overflow)
        ));
    }
}

pub mod counter;
pub mod proposal;
pub mod realm;
pub mod vote_record;
pub mod voter;

pub use counter::*;
pub use proposal::*;
pub use realm::*;
pub use vote_record::*;
pub use voter::*;

#[cfg(test)]
mod size_tests {
    use super::*;
    use anchor_lang::prelude::*;

    // Sizes from docs/plan.md section 7 (including the 8-byte discriminator).
    #[test]
    fn account_sizes_match_the_plan() {
        assert_eq!(8 + Realm::INIT_SPACE, 283, "Realm");
        assert_eq!(8 + Voter::INIT_SPACE, 167, "Voter");
        assert_eq!(8 + Proposal::INIT_SPACE, 451, "Proposal");
        assert_eq!(8 + VoteRecord::INIT_SPACE, 115, "VoteRecord");
    }

    #[test]
    fn enums_are_one_byte() {
        assert_eq!(ProposalState::INIT_SPACE, 1);
        assert_eq!(VoteChoice::INIT_SPACE, 1);
        assert_eq!(WeightMode::INIT_SPACE, 1);
    }
}

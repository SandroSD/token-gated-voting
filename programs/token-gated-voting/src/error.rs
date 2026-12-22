use anchor_lang::prelude::*;

/// The only error enum of the program. Codes start at 6000 in declaration order,
/// so do NOT reorder variants once deployed (clients decode by number).
#[error_code]
pub enum VoteError {
    #[msg("Signer is not allowed to perform this action")]
    Unauthorized,
    #[msg("Proposal is not in a state that allows this action")]
    InvalidState,
    #[msg("Voting has not started yet")]
    VotingNotStarted,
    #[msg("Voting period has ended")]
    VotingEnded,
    #[msg("Voting period has not ended yet")]
    VotingNotEnded,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Deposited balance is lower than the requested amount")]
    InsufficientDeposit,
    #[msg("Tokens are locked until the lock expires and active proposals finish")]
    TokensLocked,
    #[msg("Deposited weight is below the minimum required to create a proposal")]
    BelowProposalThreshold,
    #[msg("Too many active proposals for this proposer")]
    TooManyActiveProposals,
    #[msg("Basis points value is out of range")]
    InvalidBps,
    #[msg("Voting duration is outside the allowed range")]
    InvalidDuration,
    #[msg("Text is longer than the allowed maximum")]
    StringTooLong,
    #[msg("Mint does not match the one configured for this realm")]
    WrongMint,
    #[msg("Voter does not hold the membership badge")]
    NotAMember,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("New vote choice equals the current one")]
    SameChoice,
    #[msg("Proposal already has votes")]
    HasVotes,
    #[msg("Voter has no voting weight")]
    NoWeight,
    #[msg("Mint uses a Token-2022 extension this program does not support")]
    UnsupportedMintExtension,
    #[msg("Proposal is not in a terminal state")]
    ProposalNotTerminal,
    #[msg("Deposit was made after voting started, so it cannot vote on this proposal")]
    DepositTooLate,
}

#[cfg(test)]
mod tests {
    use super::*;

    // Clients decode errors by number: lock the order of the first and last variants.
    #[test]
    fn error_numbering_is_stable() {
        assert_eq!(VoteError::Unauthorized as u32, 0);
        assert_eq!(VoteError::Overflow as u32, 15);
        assert_eq!(VoteError::DepositTooLate as u32, 21);
    }
}

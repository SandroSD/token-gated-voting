use anchor_lang::prelude::*;
use anchor_spl::token_2022::spl_token_2022::extension::ExtensionType;

use crate::error::VoteError;

/// The fields of a badge token account that the membership rules look at.
pub struct BadgeView {
    pub mint: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
}

/// Pure rule. With no gate (`gate_mint` is the default pubkey) everyone passes. With a gate, the
/// member needs a badge account of that mint, owned by `expected_owner`, holding at least one.
pub fn check_membership(
    gate_mint: Pubkey,
    expected_owner: Pubkey,
    badge: Option<BadgeView>,
) -> Result<()> {
    if gate_mint == Pubkey::default() {
        return Ok(());
    }
    match badge {
        Some(b) if b.mint == gate_mint && b.owner == expected_owner && b.amount >= 1 => Ok(()),
        _ => err!(VoteError::NotAMember),
    }
}

/// A member can hold one badge at most.
pub fn check_issue(current_amount: u64) -> Result<()> {
    require!(current_amount == 0, VoteError::InvalidState);
    Ok(())
}

/// There must be a badge to revoke.
pub fn check_revoke(current_amount: u64) -> Result<()> {
    require!(current_amount >= 1, VoteError::NotAMember);
    Ok(())
}

/// Shape of a valid badge mint: no decimals, nothing minted yet, only the realm can mint, it is
/// non-transferable, and the realm is its permanent delegate (so it can revoke).
pub fn check_badge_mint(
    decimals: u8,
    supply: u64,
    mint_authority: Option<Pubkey>,
    extensions: &[ExtensionType],
    permanent_delegate: Option<Pubkey>,
    realm: Pubkey,
) -> Result<()> {
    let valid = decimals == 0
        && supply == 0
        && mint_authority == Some(realm)
        && extensions.contains(&ExtensionType::NonTransferable)
        && permanent_delegate == Some(realm);
    require!(valid, VoteError::WrongMint);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(n: u8) -> Pubkey {
        Pubkey::new_from_array([n; 32])
    }

    fn badge(mint: Pubkey, owner: Pubkey, amount: u64) -> Option<BadgeView> {
        Some(BadgeView {
            mint,
            owner,
            amount,
        })
    }

    #[test]
    fn no_gate_lets_everyone_in() {
        assert!(check_membership(Pubkey::default(), key(1), None).is_ok());
    }

    #[test]
    fn gate_accepts_a_matching_badge() {
        assert!(check_membership(key(9), key(1), badge(key(9), key(1), 1)).is_ok());
    }

    #[test]
    fn gate_rejects_missing_empty_foreign_and_wrong_owner_badges() {
        let not_a_member: anchor_lang::error::Error = VoteError::NotAMember.into();
        for b in [
            None,
            badge(key(9), key(1), 0),
            badge(key(8), key(1), 1),
            badge(key(9), key(2), 1),
        ] {
            assert_eq!(
                check_membership(key(9), key(1), b).unwrap_err(),
                not_a_member
            );
        }
    }

    #[test]
    fn issue_and_revoke_rules() {
        assert!(check_issue(0).is_ok());
        assert_eq!(check_issue(1).unwrap_err(), VoteError::InvalidState.into());
        assert!(check_revoke(1).is_ok());
        assert_eq!(check_revoke(0).unwrap_err(), VoteError::NotAMember.into());
    }

    #[test]
    fn badge_mint_shape() {
        let realm = key(5);
        let good = [
            ExtensionType::NonTransferable,
            ExtensionType::PermanentDelegate,
        ];
        assert!(check_badge_mint(0, 0, Some(realm), &good, Some(realm), realm).is_ok());

        let wrong: anchor_lang::error::Error = VoteError::WrongMint.into();
        let cases = [
            check_badge_mint(6, 0, Some(realm), &good, Some(realm), realm),
            check_badge_mint(0, 1, Some(realm), &good, Some(realm), realm),
            check_badge_mint(0, 0, Some(key(6)), &good, Some(realm), realm),
            check_badge_mint(0, 0, None, &good, Some(realm), realm),
            check_badge_mint(
                0,
                0,
                Some(realm),
                &[ExtensionType::PermanentDelegate],
                Some(realm),
                realm,
            ),
            check_badge_mint(0, 0, Some(realm), &good, Some(key(6)), realm),
            check_badge_mint(0, 0, Some(realm), &good, None, realm),
        ];
        for result in cases {
            assert_eq!(result.unwrap_err(), wrong);
        }
    }
}

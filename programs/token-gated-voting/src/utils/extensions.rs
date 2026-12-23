use anchor_lang::prelude::*;
use anchor_spl::{
    token_2022::spl_token_2022::{
        extension::{
            permanent_delegate::PermanentDelegate, BaseStateWithExtensions, ExtensionType,
            StateWithExtensions,
        },
        state::Mint as MintState,
    },
    token_interface::get_mint_extension_data,
};

use crate::error::VoteError;

/// Extensions a GOVERNANCE mint must not have, because each breaks a promise of this program:
/// - `TransferFeeConfig`, `TransferHook`: the amount received differs from the amount sent, or
///   a foreign program runs in the middle of a deposit or withdrawal.
/// - `PermanentDelegate`: a third party could take tokens out of the vault.
/// - `DefaultAccountState`: the vault could be created frozen and block every deposit.
/// - `ConfidentialTransferMint`: balances can be hidden from the vault accounting.
/// - `Pausable`: transfers can be stopped, which would trap deposits.
const DENIED_GOVERNANCE_EXTENSIONS: [ExtensionType; 6] = [
    ExtensionType::TransferFeeConfig,
    ExtensionType::TransferHook,
    ExtensionType::PermanentDelegate,
    ExtensionType::DefaultAccountState,
    ExtensionType::ConfidentialTransferMint,
    ExtensionType::Pausable,
];

/// Pure rule: the governance mint may carry any extension except the denied ones.
pub fn check_governance_extensions(types: &[ExtensionType]) -> Result<()> {
    require!(
        !types
            .iter()
            .any(|t| DENIED_GOVERNANCE_EXTENSIONS.contains(t)),
        VoteError::UnsupportedMintExtension
    );
    Ok(())
}

/// Lists the extensions of a mint account. A mint owned by the classic token program has none.
pub fn read_extension_types(mint: &AccountInfo) -> Result<Vec<ExtensionType>> {
    if *mint.owner != anchor_spl::token_2022::spl_token_2022::id() {
        return Ok(Vec::new());
    }
    let data = mint.try_borrow_data()?;
    let state = StateWithExtensions::<MintState>::unpack(&data)?;
    Ok(state.get_extension_types()?)
}

/// The permanent delegate of a mint, if the extension is present and set.
pub fn read_permanent_delegate(mint: &AccountInfo) -> Result<Option<Pubkey>> {
    let extension = get_mint_extension_data::<PermanentDelegate>(mint)?;
    Ok(Option::<Pubkey>::from(extension.delegate))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_extensions_is_fine() {
        assert!(check_governance_extensions(&[]).is_ok());
    }

    #[test]
    fn harmless_extensions_are_fine() {
        let types = [
            ExtensionType::MetadataPointer,
            ExtensionType::TokenMetadata,
            ExtensionType::InterestBearingConfig,
        ];
        assert!(check_governance_extensions(&types).is_ok());
    }

    #[test]
    fn every_denied_extension_is_rejected() {
        for denied in DENIED_GOVERNANCE_EXTENSIONS {
            // Mixed with a harmless one, to show the scan looks at the whole list.
            let types = [ExtensionType::MetadataPointer, denied];
            assert_eq!(
                check_governance_extensions(&types).unwrap_err(),
                VoteError::UnsupportedMintExtension.into(),
                "{denied:?} should be rejected"
            );
        }
    }
}

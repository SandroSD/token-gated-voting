use anchor_lang::prelude::*;

#[constant]
pub const COUNTER_SEED: &[u8] = b"counter";

#[constant]
pub const HELLO_WORLD_LAMPORTS: u64 = 1;

#[constant]
pub const MAX_COUNT: u64 = 10;

// ---- Voting program (see docs/plan.md section 7) ----

#[constant]
pub const REALM_SEED: &[u8] = b"realm";

#[constant]
pub const VAULT_SEED: &[u8] = b"vault";

#[constant]
pub const VOTER_SEED: &[u8] = b"voter";

#[constant]
pub const PROPOSAL_SEED: &[u8] = b"proposal";

#[constant]
pub const VOTE_SEED: &[u8] = b"vote";

/// Basis points that equal 100%.
pub const MAX_BPS: u16 = 10_000;

/// Minimum allowed pass threshold: a strict-majority style floor (50%).
pub const MIN_PASS_THRESHOLD_BPS: u16 = 5_000;

pub const MAX_REALM_NAME_LEN: usize = 32;
pub const MAX_TITLE_LEN: usize = 64;
pub const MAX_URI_LEN: usize = 128;

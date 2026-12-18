# App 1 · Token-gated voting dApp: design plan (v1.0, APPROVED 18/12/2026)

Status: APPROVED by Sandro on 18/12/2026. Code may start, in plan mode and tests first. Where section 0 and a later section disagree, section 0 wins.

## 0. Approved decisions and scope (18/12/2026)

1. Design B (deposit escrow + vote lock), soulbound Token-2022 badge as the gate, fungible token as the weight.
2. Quorum gap fix: a voter can vote a proposal only if their last deposit happened at or before `proposal.voting_starts_at`. Later deposits do not count for already-open proposals. Implementation: `Voter.last_deposit_at: i64` (set in `deposit`), checked in `cast_vote` (error `DepositTooLate`). Voter account grows from 159 to 167 bytes including the discriminator (see section 7; recompute with `INIT_SPACE`).
3. Differentiator: per-proposal quadratic weighting (`WeightMode::{Linear, Quadratic}`).
4. Build order: MVP on a classic SPL mint first; the Token-2022 badge comes after the MVP works.
5. Scope: medium, aimed at a portfolio piece (no launch intended). 14 instructions: the 9 MVP ones + `issue_membership`, `revoke_membership`, `close_vote_record`, `close_proposal` + quadratic mode. Optional extras (STRETCH): `change_vote`, `set_delegate`, `update_realm_config`.
6. README headline: a closed-group vote (for example a bootcamp cohort picking demo-day topics) where each member's voice depends on a non-transferable badge and locked tokens, and whales weigh less thanks to quadratic voting.
7. Realm authority: a single wallet on devnet, documented as a trust assumption.
8. Tests run on localnet; deployments target devnet only; never mainnet.

Source: the research report of 18/12/2026 (Anchor 1.x docs, Realms / SPL Governance docs, OpenZeppelin, Snapshot, Metaplex, Token-2022 docs, post-mortems) plus my own observations. Items that are my inference are marked <b>➕</b>. Sizes and rent figures are hand-computed and must be checked against `INIT_SPACE` and `getMinimumBalanceForRentExemption` before relying on them.

## 1. What the app is (one paragraph)

Members of a small community deposit a governance token into a program-owned vault. Their voting weight is their deposit, and the deposit stays locked until every proposal they voted on has ended. Only holders of a non-transferable Token-2022 membership badge may join. Proposals move through a guarded state machine (Draft → Active → Succeeded / Defeated / Cancelled), and the result is recorded on-chain. The differentiating feature is an optional quadratic weighting mode per proposal, which only makes sense because the badge limits one person to one wallet.

## 2. Why this design (the decision)

| Design | Double-vote safe | Flash-loan safe | Devnet risk | Verdict |
|---|---|---|---|---|
| A · Live wallet balance | No | No | Low | Rejected: fails the point of the exercise |
| <b>B · Deposit escrow + vote lock</b> | Yes | Yes | Low–medium | <b>Chosen</b> (pattern used by Realms TokenOwnerRecord, Voter Stake Registry, Jupiter lock-to-vote) |
| C · Escrowless freeze lock | Yes | Yes | Medium | Possible stretch variant |
| D · Transfer-hook checkpoints | Yes | Yes | High | Too much for app 1 |

Solana has no historical balance snapshot, so locking the deposit is the practical way to stop "vote, move tokens, vote again" and borrowed-capital votes. Reference incident: Beanstalk, April 2022 (a flash-loan governance attack).

Rule of thumb for the design: <b>the soulbound badge is the gate, the fungible token is the weight.</b>

## 3. Use cases ("this dApp is useful for ...")

| Use case | Features it relies on |
|---|---|
| Bootcamp or builder cohort choosing demo-day themes or grant splits | Badge gate, quadratic mode, short windows, abstain |
| Hackathon team or club deciding on spending or rules with a contribution-points token | Linear weight, deposit lock, quorum, change vote |
| Creator community letting supporters steer content | Minimum weight to propose, delegation |
| Small DAO running signalling votes before a multisig executes | Parameter snapshot, permissionless finalize, events as audit trail |
| Study group or open-source project prioritizing a roadmap | Abstain, quorum, proposal URI + content hash |

## 4. Feature tiers

<b>MVP (must have)</b>
1. `initialize_realm` (governance mint, vault PDA, parameters).
2. `create_voter`, `deposit`, `withdraw` (blocked while `now < lock_until`).
3. `create_proposal` (Draft) → `activate_proposal` → `finalize_proposal` (permissionless) and `cancel_proposal`.
4. `cast_vote` Yes / No / Abstain, linear weight, one VoteRecord per (proposal, voter).
5. Events, one custom error enum, frontend list / detail / vote, devnet deployment.

<b>V1 (makes it genuinely useful)</b>
6. Soulbound membership badge: `issue_membership`, `revoke_membership` (Token-2022 NonTransferable + PermanentDelegate + Metadata).
7. <b>Quadratic mode per proposal</b> (the differentiator).
8. `change_vote`.
9. `set_delegate` (vote-only delegate).
10. `close_vote_record`, `close_proposal` (rent recovery), `update_realm_config`.

<b>STRETCH</b>: lock-duration multiplier, cool-off window, multi-choice, commit-reveal, one typed treasury payout with a hold-up delay, freeze-lock variant, transfer-hook checkpoints, an indexer.

<b>OUT OF SCOPE</b>: arbitrary instruction execution, Realms / VSR plugin compatibility, conviction voting, recursive delegation, confidential voting, mainnet, upgradeable governance of the program itself, cNFT gating.

Build order that lowers risk: build the MVP on a classic SPL mint first, then add Token-2022 in V1.

## 5. Voting rules

- Weight: `Linear = deposited` or `Quadratic = isqrt(deposited)` (integer square root on u128, bounded loop).
- Tallies in u128 with `checked_*`; ratios compared by cross-multiplication; no floats.
- Quorum uses raw tokens (mode-independent): `participating_raw * 10_000 >= quorum_bps * quorum_base`.
- Pass: `yes > no && yes * 10_000 >= pass_threshold_bps * (yes + no)`.
- Abstain counts toward quorum, not toward the pass ratio.
- Time: `Clock::get()?.unix_timestamp` (seconds).
- Parameters (quorum, threshold) are copied into the Proposal at creation, so later config changes cannot move the goalposts.
- Finalize is a lazy, permissionless crank: anyone can call it after `voting_ends_at`.
- Changing a vote is allowed while Active, and does not shorten the deposit lock.
- Result is recorded only. No arbitrary execution.

## 6. State machine

```text
[Draft]  --activate (proposer)------------------> [Active]
[Active] --finalize (ANYONE, now >= ends_at)----> [Succeeded] | [Defeated]
[Draft]  --cancel (proposer or realm authority)-> [Cancelled]
[Active] --cancel (proposer if vote_count == 0; authority before ends_at)--> [Cancelled]
Terminal = Succeeded | Defeated | Cancelled  ->  close_proposal (proposer), close_vote_record (voter)
cast_vote / change_vote only in Active with starts_at <= now < ends_at
```

## 7. Data structures (Anchor 1.x, `#[derive(InitSpace)]`, space = 8 + INIT_SPACE, no realloc)

Enums (1 byte each): `ProposalState { Draft, Active, Succeeded, Defeated, Cancelled }`, `VoteChoice { Yes, No, Abstain }`, `WeightMode { Linear, Quadratic }`.

### Realm

Seeds `[b"realm", authority, name_bytes]` (name ≤ 32 bytes). Rent payer: authority. Not closed in scope.

| Field | Type | Bytes |
|---|---|---|
| authority | Pubkey | 32 |
| governance_mint | Pubkey | 32 |
| governance_token_program | Pubkey | 32 |
| membership_mint (default = no gate) | Pubkey | 32 |
| name | String max 32 | 36 |
| min_weight_to_propose | u64 | 8 |
| min_voting_secs | i64 | 8 |
| max_voting_secs | i64 | 8 |
| quorum_bps | u16 | 2 |
| pass_threshold_bps | u16 | 2 |
| max_active_proposals | u8 | 1 |
| proposal_count | u64 | 8 |
| total_deposited | u64 | 8 |
| bump | u8 | 1 |
| vault_bump | u8 | 1 |
| reserved | [u8; 64] | 64 |
| <b>Total</b> | | <b>275 + 8 = 283</b> |

### Vault (token account)

Seeds `[b"vault", realm]`; `token::mint = governance_mint`, `token::authority = realm`, `token::token_program = governance_token_program`. 165 bytes for a plain SPL account.

### Voter (deposit record)

Seeds `[b"voter", realm, owner]`. Closable (V1) when `deposited == 0 && active_proposals == 0 && now >= lock_until`; rent to the owner.

| Field | Type | Bytes |
|---|---|---|
| realm | Pubkey | 32 |
| owner | Pubkey | 32 |
| delegate | Option<Pubkey> | 33 |
| deposited | u64 | 8 |
| lock_until | i64 | 8 |
| last_deposit_at | i64 | 8 |
| active_proposals | u8 | 1 |
| votes_cast | u32 | 4 |
| bump | u8 | 1 |
| reserved | [u8; 32] | 32 |
| <b>Total</b> | | <b>159 + 8 = 167</b> |

### Proposal

Seeds `[b"proposal", realm, proposal_count_le_bytes]` (monotonic id, so proposals are listable by deriving ids 0..count). `realm` is the first field (offset 8), so a memcmp filter works. Closable (V1) by the proposer in a terminal state.

| Field | Type | Bytes |
|---|---|---|
| realm | Pubkey | 32 |
| id | u64 | 8 |
| proposer | Pubkey | 32 |
| title | String max 64 | 68 |
| description_uri | String max 128 | 132 |
| description_hash | [u8; 32] | 32 |
| state | ProposalState | 1 |
| weight_mode | WeightMode | 1 |
| created_at | i64 | 8 |
| voting_secs | i64 | 8 |
| voting_starts_at | i64 | 8 |
| voting_ends_at | i64 | 8 |
| quorum_bps (snapshot) | u16 | 2 |
| pass_threshold_bps (snapshot) | u16 | 2 |
| quorum_base (total_deposited at activation) | u64 | 8 |
| yes_weight | u128 | 16 |
| no_weight | u128 | 16 |
| abstain_weight | u128 | 16 |
| participating_raw | u64 | 8 |
| vote_count | u32 | 4 |
| bump | u8 | 1 |
| reserved | [u8; 32] | 32 |
| <b>Total</b> | | <b>443 + 8 = 451</b> |

### VoteRecord

Seeds `[b"vote", proposal, voter_owner]`. A second `init` fails, which is the duplicate-vote guard. Closable (V1) by the voter once the proposal is terminal; rent to the voter.

| Field | Type | Bytes |
|---|---|---|
| proposal | Pubkey | 32 |
| voter | Pubkey | 32 |
| choice | VoteChoice | 1 |
| raw_amount | u64 | 8 |
| weight | u64 | 8 |
| voted_at | i64 | 8 |
| change_count | u8 | 1 |
| bump | u8 | 1 |
| reserved | [u8; 16] | 16 |
| <b>Total</b> | | <b>107 + 8 = 115</b> |

Approximate rent (to verify): Realm ≈ 0.00286 SOL, Voter ≈ 0.00200, Proposal ≈ 0.00404, VoteRecord ≈ 0.00170.

## 8. Instructions

General rules: `Interface<TokenInterface>` and `InterfaceAccount<Mint / TokenAccount>`; token moves use `transfer_checked`; vault signer seeds are the realm's seeds; no `remaining_accounts`; no `init_if_needed` on state accounts; one `#[error_code]` enum.

| # | Instruction | Tier | Signer | Key checks | Effect |
|---|---|---|---|---|---|
| 1 | initialize_realm | MVP | authority | name ≤ 32; bps ≤ 10_000; threshold ≥ 5_000; 0 < min ≤ max secs; optionally reject mints with TransferFee / TransferHook | Creates realm and vault |
| 2 | create_voter | MVP | owner | if gate set: badge amount ≥ 1 | Creates voter |
| 3 | deposit | MVP | owner | amount > 0; mint and token program pinned | transfer_checked in; credit the RECEIVED amount (vault delta after reload); set `last_deposit_at = now` |
| 4 | withdraw | MVP | owner | amount > 0; ≤ deposited; `now >= lock_until`; `active_proposals == 0` | transfer_checked out, signed by realm PDA |
| 5 | create_proposal | MVP | proposer | title 1..=64; uri ≤ 128; duration in range; deposited ≥ min weight; active < max | Draft; snapshot bps; id++ |
| 6 | activate_proposal | MVP | proposer | state == Draft; total_deposited > 0 | Active; starts/ends; quorum_base |
| 7 | cast_vote | MVP | owner or delegate | Active; in window; signer is owner or delegate; deposited > 0; `last_deposit_at <= proposal.voting_starts_at` (else DepositTooLate); [V1] badge | Weight into tally; lock_until = max(lock_until, ends_at); VoteRecord created |
| 8 | change_vote | V1 | owner or delegate | same window checks; new ≠ old | Move weight |
| 9 | finalize_proposal | MVP | anyone | Active; `now >= ends_at` | Succeeded / Defeated; proposer active -= 1 |
| 10 | cancel_proposal | MVP | proposer or authority | Draft/Active; proposer only if Draft or no votes | Cancelled |
| 11 | issue_membership | V1 | authority | badge mint pinned; NonTransferable present; ATA amount == 0 | mint_to 1 |
| 12 | revoke_membership | V1 | authority | has_one authority | burn via permanent delegate |
| 13 | set_delegate | V1 | owner | delegate ≠ owner | Sets delegate |
| 14 | close_vote_record | V1 | voter | proposal terminal or closed | Rent to voter |
| 15 | close_proposal | V1 | proposer | terminal state | Rent to proposer |
| 16 | update_realm_config | V1 | authority | same validation as #1 | Affects new proposals only |

### Errors (`VoteError`, numbered from 6000 in declaration order)

`Unauthorized`, `InvalidState`, `VotingNotStarted`, `VotingEnded`, `VotingNotEnded`, `ZeroAmount`, `InsufficientDeposit`, `TokensLocked`, `BelowProposalThreshold`, `TooManyActiveProposals`, `InvalidBps`, `InvalidDuration`, `StringTooLong`, `WrongMint`, `NotAMember`, `Overflow`, `SameChoice`, `HasVotes`, `NoWeight`, `UnsupportedMintExtension`, `ProposalNotTerminal`, `DepositTooLate`.

### Events (`emit!`)

RealmCreated, VoterCreated, Deposited, Withdrawn, ProposalCreated, ProposalActivated, VoteCast, VoteChanged, ProposalFinalized (full tally, so history survives account closure), ProposalCancelled, MemberIssued, MemberRevoked, DelegateSet, ProposalClosed, RealmUpdated.

## 9. Token-2022 badge

| Extension | Use here | Status |
|---|---|---|
| NonTransferable | Soulbound membership badge | Planned for V1 |
| PermanentDelegate | Realm PDA can burn / revoke the badge (admin trust trade-off: disclose it) | Planned for V1 |
| MetadataPointer + TokenMetadata | Badge name, symbol, URI | Planned for V1 |
| TransferHook | Checkpointing | Stretch only |
| ConfidentialTransfer | Privacy | Out of scope (devnet status unverified) |
| InterestBearing / ScaledUiAmount | None | Avoid: UI amount ≠ raw amount |

Honest limit: one badge per wallet is only as Sybil-resistant as the issuer's off-chain identity check. Document it in the README.

## 10. Test plan

Stack: mocha + `@anchor-lang/core`; LiteSVM optional for clock control.

| # | Test | Expected |
|---|---|---|
| 1 | init realm; vault owned by the realm PDA | OK |
| 2 | init with quorum_bps 10_001 or min > max secs | InvalidBps / InvalidDuration |
| 3 | create_voter without badge (gated realm) | NotAMember |
| 4 | deposit 0 | ZeroAmount |
| 5 | deposit with wrong mint | WrongMint / ConstraintTokenMint |
| 6 | deposit more than wallet balance | Token program error |
| 7 | create_proposal below threshold | BelowProposalThreshold |
| 8 | exceed max active proposals | TooManyActiveProposals |
| 9 | title of 65 chars / duration out of range | StringTooLong / InvalidDuration |
| 10 | non-proposer activates | Unauthorized / ConstraintHasOne |
| 11 | vote in Draft | InvalidState |
| 12 | vote happy path (linear) | Tally == deposit |
| 13 | <b>duplicate vote</b> | "already in use" on VoteRecord init |
| 14 | vote after ends_at | VotingEnded |
| 15 | <b>withdraw before lock</b> | TokensLocked |
| 16 | second wallet votes with the same tokens | Impossible: tokens are in the vault |
| 17 | finalize before end | VotingNotEnded |
| 18 | finalize by a random wallet after end | OK |
| 19 | finalize twice / vote in Succeeded | InvalidState |
| 20 | quorum not met → Defeated; met + threshold → Succeeded; tie → Defeated | States |
| 21 | abstain counts toward quorum, not the ratio | Verified tally |
| 22 | change_vote; same choice | OK / SameChoice |
| 23 | delegate votes; stranger votes | OK / Unauthorized |
| 24 | quadratic: 1e8 base units → weight 1e4; isqrt of 0, 1, u64::MAX | Exact |
| 25 | overflow near u64::MAX (test mint with huge supply) | Overflow, not panic |
| 26 | cancel by non-proposer non-authority | Unauthorized |
| 27 | proposer cancels Active with votes | HasVotes |
| 28 | close_proposal while Active; close twice | ProposalNotTerminal / AccountNotInitialized |
| 29 | withdraw after lock | Balances restored |
| 30 | revoked badge then vote | NotAMember |
| 31 | badge transfer attempt | NonTransferable error |
| 32 | deposit after voting started, then vote that proposal | DepositTooLate |

Reconciliation invariants to assert after every flow:
- `vault.amount == realm.total_deposited == Σ voter.deposited`.
- `yes + no + abstain == Σ vote_record.weight`; `participating_raw == Σ raw_amount`.
- `vote_count == number of VoteRecord PDAs`.
- Wallet balances: before − deposit + withdraw == after.
- Rent refunds on close credit the expected recipient.

Time-based tests (devnet has no clock warp): (1) configurable short windows (5 to 10 s minimum in test realms) plus a sleep; (2) LiteSVM `setClock` to set the unix timestamp (warp_to_slot does not update the timestamp); (3) a devnet smoke script with a 60 s window whose transaction signatures become the rubric's "real transactions". Whether Surfpool supports time travel is unverified.

## 11. Frontend plan

React + wallet-adapter + `@anchor-lang/core` (web3.js v1 only; do not mix web3.js v2).

Screens: (1) connect + realm picker; (2) proposals list with state badges and countdowns; (3) proposal detail with tally bars, quorum progress, your vote, Vote / Change, and a "Finalize" button once ended; (4) create-proposal form with client validation mirroring program limits; (5) my account (badge, deposited, lock_until, deposit / withdraw, delegate); plus an admin panel to issue / revoke badges.

Read path: derive the Realm PDA, derive proposal ids 0..count, `getMultipleAccountsInfo` and decode; fallback memcmp at offset 8. Write path: build → sign → send → confirm → refetch, with visible status. Error mapping from the IDL `errors` array, plus "already in use" → "You already voted". Pitfalls: stale IDL (copy it after every `anchor build`), pin wallet-adapter versions, public devnet RPC rate limits (prefer `onAccountChange` on the open proposal, throttle polling, or use a provider key).

## 12. Security checklist

- State accounts validated by seeds + bump, `has_one`, discriminator; `init` only on state accounts.
- Mints and token program pinned to the realm's stored values; badge mint confirmed NonTransferable.
- Vault authority is the realm PDA; signer seeds only in withdraw and badge CPIs.
- `transfer_checked`; credit the received amount (fee-safe).
- Time guards on vote, finalize and withdraw.
- Parameters snapshotted per proposal.
- All arithmetic checked, u128 tallies, `overflow-checks = true`.
- Close only in terminal states, to the rightful payer.
- No `remaining_accounts`, no arbitrary CPI.
- Delegate can vote but cannot withdraw or change the delegate.
- Authority powers and upgrade authority documented (ideally a multisig with a time lock for a real deployment).

## 13. Scope and risk

| Item | Estimate |
|---|---|
| Instructions | MVP 9, V1 total 16 |
| Accounts | 4 program accounts + vault + badge mint / ATAs |
| Tests | ~25 MVP, ~40 with V1 |
| Screens | 5 + admin panel |
| Effort (inference) | MVP about 1–1.5 weeks part-time; V1 about +1 week |

Riskiest parts: Token interface CPIs with Token-2022; time-dependent tests; Anchor 1.x syntax drift from older tutorials; devnet RPC limits during the demo.

Cut first, in order: quadratic mode → delegation → close instructions → badge revocation → change_vote. Never cut: the deposit lock, duplicate-vote protection, failure tests, permissionless finalize.

## 14. Toolchain facts (verified in the Anchor docs per the research)

- Anchor 1.x: TypeScript client is `@anchor-lang/core`; it works only with web3.js v1.
- `anchor test` defaults to Surfpool (`--validator legacy` keeps solana-test-validator); `anchor init` defaults to a LiteSVM Rust test template, so use `--test-template mocha` for TypeScript.
- Duplicate mutable accounts are rejected by default; only one `#[error_code]` per program.
- `CpiContext::new(Token::id(), cpi_accounts)` (no program `AccountInfo`); `UncheckedAccount` instead of `AccountInfo`.
- 1.1.x: Rust MSRV 1.89, Node >= 20.18. Newer releases exist (1.2.0, 1.2.2 with Token-2022 safety fixes); stay on 1.1.2 for this project and mention it in the README.

## 15. Open questions (ANSWERED 18/12/2026, see section 0)

1. <b>Confirm design B</b> (deposit escrow + vote lock) and the badge-as-gate idea.
2. Is the quadratic mode the differentiator you want, or do you prefer another (for example delegation)?
3. <b>➕ Design gap I found (not in the research):</b> deposits made AFTER activation count in `participating_raw` but not in `quorum_base`, so participation can exceed 100% and quorum becomes easier to reach. Options: (a) accept and document it; (b) compute quorum against `total_deposited` at finalize; (c) only count deposits made before `voting_starts_at` (a `deposited_at` field in Voter). I lean to (c) for correctness, at the cost of one more field and rule.
4. MVP first on a classic SPL mint, with Token-2022 added in V1: OK?
5. Use case to put in the README as the headline (one of section 3).
6. Realm authority: a single wallet on devnet, documented as a trust assumption: OK?

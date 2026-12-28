import type { IdlAccounts } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { TokenGatedVoting } from "../idl/token_gated_voting";

export type RealmData = IdlAccounts<TokenGatedVoting>["realm"];
export type ProposalData = IdlAccounts<TokenGatedVoting>["proposal"] & { key: PublicKey };
export type VoteRecordData = IdlAccounts<TokenGatedVoting>["voteRecord"];

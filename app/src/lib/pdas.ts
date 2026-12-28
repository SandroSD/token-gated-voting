import { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID } from "./program";

const find = (seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];

export const realmPda = (authority: PublicKey, name: string) =>
  find([Buffer.from("realm"), authority.toBuffer(), Buffer.from(name)]);
export const vaultPda = (realm: PublicKey) => find([Buffer.from("vault"), realm.toBuffer()]);
export const voterPda = (realm: PublicKey, owner: PublicKey) =>
  find([Buffer.from("voter"), realm.toBuffer(), owner.toBuffer()]);
export const proposalPda = (realm: PublicKey, id: BN | number) =>
  find([Buffer.from("proposal"), realm.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)]);
export const voteRecordPda = (proposal: PublicKey, owner: PublicKey) =>
  find([Buffer.from("vote"), proposal.toBuffer(), owner.toBuffer()]);

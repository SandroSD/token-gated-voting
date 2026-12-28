import { useMemo } from "react";
import { AnchorProvider, Program } from "@anchor-lang/core";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import idl from "../idl/token_gated_voting.json";
import type { TokenGatedVoting } from "../idl/token_gated_voting";

export const PROGRAM_ID = new PublicKey(idl.address);

// Read-only wallet: lets us decode accounts before anybody connects.
const readonlyKey = Keypair.generate().publicKey;
const readonlyWallet = {
  publicKey: readonlyKey,
  signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T): Promise<T> => tx,
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> => txs,
};

export function useProgram(): Program<TokenGatedVoting> {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  return useMemo(() => {
    const provider = new AnchorProvider(connection, wallet ?? readonlyWallet, {
      commitment: "confirmed",
      preflightCommitment: "confirmed",
    });
    return new Program(idl as TokenGatedVoting, provider);
  }, [connection, wallet]);
}

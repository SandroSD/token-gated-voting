// Creates a demo realm on devnet for the frontend and gives YOUR browser wallet tokens and a badge.
// Run it with:   SEED_MEMBER=<your browser wallet public key> anchor run seed --provider.cluster devnet
// The authority is the wallet from Anchor.toml. SEED_MEMBER is a PUBLIC key: no secret is needed or written.
// It does NOT create the voter account or deposit: do that in the UI, so the UI gets exercised.
import * as anchor from "@anchor-lang/core";
import { Program } from "@anchor-lang/core";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMint2Instruction,
  createInitializeNonTransferableMintInstruction,
  createInitializePermanentDelegateInstruction,
  createMintToInstruction,
  ExtensionType,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  getMintLen,
  MINT_SIZE,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { TokenGatedVoting } from "../target/types/token_gated_voting";

const { PublicKey, SystemProgram, Keypair, Transaction } = anchor.web3;
const BN = anchor.BN;
const TOKEN = 1_000_000; // 6 decimals
const MEMBER_TOKENS = 1_000;
const MEMBER_SOL = 0.1;

describe("devnet seed", function () {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.tokenGatedVoting as Program<TokenGatedVoting>;
  const wallet = (provider.wallet as anchor.Wallet).payer;
  const confirmed = { commitment: "confirmed", preflightCommitment: "confirmed" } as const;
  const log = (m: string) => console.log(`  ${m}`);
  const send = (ixs: anchor.web3.TransactionInstruction[], signers: anchor.web3.Keypair[] = []) =>
    provider.sendAndConfirm(new Transaction().add(...ixs), signers, confirmed);
  const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];

  it("creates a demo realm and funds your browser wallet", async function () {
    this.timeout(5 * 60 * 1000);
    const endpoint = provider.connection.rpcEndpoint;
    if (!/devnet|127\.0\.0\.1|localhost/.test(endpoint)) {
      throw new Error(`Refusing to run against ${endpoint}: devnet or localhost only`);
    }
    if (!process.env.SEED_MEMBER) throw new Error("Set SEED_MEMBER to your browser wallet PUBLIC key");
    const member = new PublicKey(process.env.SEED_MEMBER);
    const balance = await provider.connection.getBalance(wallet.publicKey, "confirmed");
    if (balance < 0.3 * 1e9) throw new Error("The authority wallet needs at least 0.3 SOL (https://faucet.solana.com)");

    // governance token (classic SPL, 6 decimals)
    const govMint = Keypair.generate();
    await send(
      [
        SystemProgram.createAccount({
          fromPubkey: wallet.publicKey,
          newAccountPubkey: govMint.publicKey,
          space: MINT_SIZE,
          lamports: await getMinimumBalanceForRentExemptMint(provider.connection),
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMint2Instruction(govMint.publicKey, 6, wallet.publicKey, null),
      ],
      [govMint]
    );

    // realm: 60 s minimum window, 20% quorum, 50% threshold
    const name = `demo-${Date.now().toString(36)}`;
    const realm = pda([Buffer.from("realm"), wallet.publicKey.toBuffer(), Buffer.from(name)]);
    const vault = pda([Buffer.from("vault"), realm.toBuffer()]);
    await program.methods
      .initializeRealm({
        name,
        minWeightToPropose: new BN(1),
        minVotingSecs: new BN(60),
        maxVotingSecs: new BN(3600),
        quorumBps: 2_000,
        passThresholdBps: 5_000,
        maxActiveProposals: 3,
      })
      .accountsPartial({
        authority: wallet.publicKey,
        governanceMint: govMint.publicKey,
        realm,
        vault,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // membership badge (Token-2022, NonTransferable, the realm is authority and permanent delegate)
    const badgeMint = Keypair.generate();
    const exts = [ExtensionType.NonTransferable, ExtensionType.PermanentDelegate];
    const badgeSpace = getMintLen(exts);
    await send(
      [
        SystemProgram.createAccount({
          fromPubkey: wallet.publicKey,
          newAccountPubkey: badgeMint.publicKey,
          space: badgeSpace,
          lamports: await provider.connection.getMinimumBalanceForRentExemption(badgeSpace),
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        createInitializeNonTransferableMintInstruction(badgeMint.publicKey, TOKEN_2022_PROGRAM_ID),
        createInitializePermanentDelegateInstruction(badgeMint.publicKey, realm, TOKEN_2022_PROGRAM_ID),
        createInitializeMint2Instruction(badgeMint.publicKey, 0, realm, null, TOKEN_2022_PROGRAM_ID),
      ],
      [badgeMint]
    );
    await program.methods
      .enableMembershipGate()
      .accountsPartial({ authority: wallet.publicKey, realm, membershipMint: badgeMint.publicKey })
      .rpc();

    // fund the member: SOL for fees and rent, governance tokens, and a badge
    const govAta = getAssociatedTokenAddressSync(govMint.publicKey, member);
    const badgeAta = getAssociatedTokenAddressSync(badgeMint.publicKey, member, false, TOKEN_2022_PROGRAM_ID);
    await send([
      SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: member, lamports: MEMBER_SOL * 1e9 }),
      createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, govAta, member, govMint.publicKey),
      createMintToInstruction(govMint.publicKey, govAta, wallet.publicKey, MEMBER_TOKENS * TOKEN),
      createAssociatedTokenAccountIdempotentInstruction(
        wallet.publicKey,
        badgeAta,
        member,
        badgeMint.publicKey,
        TOKEN_2022_PROGRAM_ID
      ),
    ]);
    await program.methods
      .issueMembership()
      .accountsPartial({
        authority: wallet.publicKey,
        realm,
        membershipMint: badgeMint.publicKey,
        member,
        memberBadge: badgeAta,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .rpc();

    log(`realm name        ${name}`);
    log(`REALM ADDRESS     ${realm.toBase58()}`);
    log(`member            ${member.toBase58()} (${MEMBER_TOKENS} tokens, badge, ${MEMBER_SOL} SOL)`);
    log(`explorer: https://explorer.solana.com/address/${realm.toBase58()}?cluster=devnet`);
  });
});

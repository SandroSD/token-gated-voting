// End-to-end smoke test against a real cluster (devnet), with a REAL voting window of 60 seconds.
// Run it with:   anchor run smoke --provider.cluster devnet
// It needs the program deployed to devnet and about 0.3 SOL in the wallet from Anchor.toml.
// The member wallets are created in memory only: nothing secret is written to disk.
import * as anchor from "@anchor-lang/core";
import { Program } from "@anchor-lang/core";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createAssociatedTokenAccountInstruction,
  createInitializeMint2Instruction,
  createInitializeNonTransferableMintInstruction,
  createInitializePermanentDelegateInstruction,
  createMintToInstruction,
  ExtensionType,
  getAccount,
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
const TOKEN = 1_000_000; // governance token has 6 decimals

describe("devnet smoke test", function () {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.tokenGatedVoting as Program<TokenGatedVoting>;
  const wallet = (provider.wallet as anchor.Wallet).payer;
  const confirmed = { commitment: "confirmed", preflightCommitment: "confirmed" } as const;
  const log = (m: string) => console.log(`  ${m}`);
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const send = (ixs: anchor.web3.TransactionInstruction[], signers: anchor.web3.Keypair[] = []) =>
    provider.sendAndConfirm(new Transaction().add(...ixs), signers, confirmed);
  const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];

  it("runs a full vote: realm, badges, deposits, quadratic vote, finalize, withdraw, close", async function () {
    this.timeout(15 * 60 * 1000);

    // ---- safety: this script only ever runs against devnet or a local validator ----
    const endpoint = provider.connection.rpcEndpoint;
    if (!/devnet|127\.0\.0\.1|localhost/.test(endpoint)) {
      throw new Error(`Refusing to run against ${endpoint}: devnet or localhost only`);
    }
    const balance = await provider.connection.getBalance(wallet.publicKey, "confirmed");
    log(`cluster ${endpoint}`);
    log(`wallet ${wallet.publicKey.toBase58()} has ${(balance / 1e9).toFixed(3)} SOL`);
    if (balance < 0.3 * 1e9) {
      throw new Error("The wallet needs at least 0.3 SOL. Get devnet SOL from https://faucet.solana.com");
    }
    const deployed = await provider.connection.getAccountInfo(program.programId, "confirmed");
    if (!deployed) throw new Error("The program is not deployed on this cluster");

    // ---- governance token (classic SPL, 6 decimals) ----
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
    log(`governance mint ${govMint.publicKey.toBase58()}`);

    // ---- realm: 60 s minimum window, 20% quorum, 50% threshold ----
    const name = `smoke-${Date.now().toString(36)}`;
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
    log(`realm ${realm.toBase58()}`);

    // ---- membership badge: Token-2022, NonTransferable, the realm is mint authority and delegate ----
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
    log(`badge mint ${badgeMint.publicKey.toBase58()} (gate enabled)`);

    // ---- three members, in memory only ----
    const people = [
      { name: "alice", tokens: 100, choice: { yes: {} } },
      { name: "bob", tokens: 50, choice: { no: {} } },
      { name: "carol", tokens: 10, choice: { abstain: {} } },
    ].map((p) => ({ ...p, key: Keypair.generate() }));

    for (const p of people) {
      const govAta = getAssociatedTokenAddressSync(govMint.publicKey, p.key.publicKey);
      const badgeAta = getAssociatedTokenAddressSync(
        badgeMint.publicKey,
        p.key.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );
      await send([
        SystemProgram.transfer({
          fromPubkey: wallet.publicKey,
          toPubkey: p.key.publicKey,
          lamports: 0.03 * 1e9,
        }),
        createAssociatedTokenAccountInstruction(wallet.publicKey, govAta, p.key.publicKey, govMint.publicKey),
        createMintToInstruction(govMint.publicKey, govAta, wallet.publicKey, p.tokens * TOKEN),
        createAssociatedTokenAccountIdempotentInstruction(
          wallet.publicKey,
          badgeAta,
          p.key.publicKey,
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
          member: p.key.publicKey,
          memberBadge: badgeAta,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
      const voter = pda([Buffer.from("voter"), realm.toBuffer(), p.key.publicKey.toBuffer()]);
      await program.methods
        .createVoter()
        .accountsPartial({
          owner: p.key.publicKey,
          realm,
          voter,
          memberBadge: badgeAta,
          systemProgram: SystemProgram.programId,
        })
        .signers([p.key])
        .rpc();
      await program.methods
        .deposit(new BN(p.tokens * TOKEN))
        .accountsPartial({
          owner: p.key.publicKey,
          realm,
          voter,
          governanceMint: govMint.publicKey,
          vault,
          ownerTokenAccount: govAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([p.key])
        .rpc();
      log(`${p.name}: badge issued, ${p.tokens} tokens deposited`);
    }

    // ---- proposal: quadratic, 60 s window ----
    const alice = people[0];
    const proposal = pda([
      Buffer.from("proposal"),
      realm.toBuffer(),
      new BN(0).toArrayLike(Buffer, "le", 8),
    ]);
    await program.methods
      .createProposal("Pick the demo day topic", "ipfs://smoke-test", Array(32).fill(1), new BN(60), {
        quadratic: {},
      } as any)
      .accountsPartial({
        proposer: alice.key.publicKey,
        realm,
        voter: pda([Buffer.from("voter"), realm.toBuffer(), alice.key.publicKey.toBuffer()]),
        proposal,
        systemProgram: SystemProgram.programId,
      })
      .signers([alice.key])
      .rpc();
    await program.methods
      .activateProposal()
      .accountsPartial({ proposer: alice.key.publicKey, realm, proposal })
      .signers([alice.key])
      .rpc();
    const active = await program.account.proposal.fetch(proposal);
    log(`proposal active, voting ends at unix ${active.votingEndsAt.toString()}`);

    for (const p of people) {
      const voter = pda([Buffer.from("voter"), realm.toBuffer(), p.key.publicKey.toBuffer()]);
      await program.methods
        .castVote(p.choice as any)
        .accountsPartial({
          signer: p.key.publicKey,
          realm,
          voter,
          proposal,
          voteRecord: pda([Buffer.from("vote"), proposal.toBuffer(), p.key.publicKey.toBuffer()]),
          memberBadge: getAssociatedTokenAddressSync(
            badgeMint.publicKey,
            p.key.publicKey,
            false,
            TOKEN_2022_PROGRAM_ID
          ),
          systemProgram: SystemProgram.programId,
        })
        .signers([p.key])
        .rpc();
      log(`${p.name} voted ${Object.keys(p.choice)[0]}`);
    }

    // ---- wait for the real window to end ----
    const ends = active.votingEndsAt.toNumber();
    for (;;) {
      const slot = await provider.connection.getSlot("confirmed");
      const now = await provider.connection.getBlockTime(slot);
      if (now !== null && now >= ends) break;
      log(`waiting for the voting window to end (${now === null ? "?" : ends - now}s left)`);
      await sleep(10_000);
    }

    // ---- anyone can finalize: the wallet does it here ----
    await program.methods
      .finalizeProposal()
      .accountsPartial({
        caller: wallet.publicKey,
        realm,
        proposal,
        proposerVoter: pda([Buffer.from("voter"), realm.toBuffer(), alice.key.publicKey.toBuffer()]),
      })
      .rpc();
    const done = await program.account.proposal.fetch(proposal);
    log(
      `result ${Object.keys(done.state)[0]}: yes ${done.yesWeight.toString()}, no ${done.noWeight.toString()}, ` +
        `abstain ${done.abstainWeight.toString()}, raw tokens that took part ${done.participatingRaw.toString()}`
    );
    if (!("succeeded" in done.state)) throw new Error("expected the proposal to succeed");

    // ---- everyone withdraws and closes their vote record; the proposer closes the proposal ----
    for (const p of people) {
      const voter = pda([Buffer.from("voter"), realm.toBuffer(), p.key.publicKey.toBuffer()]);
      const govAta = getAssociatedTokenAddressSync(govMint.publicKey, p.key.publicKey);
      await program.methods
        .withdraw(new BN(p.tokens * TOKEN))
        .accountsPartial({
          owner: p.key.publicKey,
          realm,
          voter,
          governanceMint: govMint.publicKey,
          vault,
          ownerTokenAccount: govAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([p.key])
        .rpc();
      await program.methods
        .closeVoteRecord()
        .accountsPartial({
          owner: p.key.publicKey,
          voteRecord: pda([Buffer.from("vote"), proposal.toBuffer(), p.key.publicKey.toBuffer()]),
          proposal,
        })
        .signers([p.key])
        .rpc();
      const back = await getAccount(provider.connection, govAta, "confirmed");
      log(`${p.name}: withdrew, wallet holds ${Number(back.amount) / TOKEN} tokens, vote record closed`);
    }
    await program.methods
      .closeProposal()
      .accountsPartial({ proposer: alice.key.publicKey, proposal })
      .signers([alice.key])
      .rpc();
    log("proposal closed");

    // ---- revoke one badge ----
    const carol = people[2];
    await program.methods
      .revokeMembership()
      .accountsPartial({
        authority: wallet.publicKey,
        realm,
        membershipMint: badgeMint.publicKey,
        member: carol.key.publicKey,
        memberBadge: getAssociatedTokenAddressSync(
          badgeMint.publicKey,
          carol.key.publicKey,
          false,
          TOKEN_2022_PROGRAM_ID
        ),
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      })
      .rpc();
    log("carol's badge revoked");

    log(`explorer: https://explorer.solana.com/address/${realm.toBase58()}?cluster=devnet`);
  });
});

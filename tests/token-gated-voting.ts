import * as anchor from "@anchor-lang/core";
import { Program } from "@anchor-lang/core";
import {
  createAssociatedTokenAccountInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import { expect } from "chai";
import { TokenGatedVoting } from "../target/types/token_gated_voting";

const { PublicKey, SystemProgram, Keypair } = anchor.web3;
const BN = anchor.BN;

describe("token-gated-voting", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.tokenGatedVoting as Program<TokenGatedVoting>;
  const authority = (provider.wallet as anchor.Wallet).payer;

  // ---- helpers ----
  const realmPda = (owner: anchor.web3.PublicKey, name: string) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("realm"), owner.toBuffer(), Buffer.from(name)],
      program.programId
    )[0];
  const vaultPda = (realm: anchor.web3.PublicKey) =>
    PublicKey.findProgramAddressSync([Buffer.from("vault"), realm.toBuffer()], program.programId)[0];

  const validArgs = (name: string) => ({
    name,
    minWeightToPropose: new BN(1_000),
    minVotingSecs: new BN(60),
    maxVotingSecs: new BN(7 * 24 * 3600),
    quorumBps: 2_000,
    passThresholdBps: 5_000,
    maxActiveProposals: 3,
  });

  // Unique realm names per run so re-running against the same validator never collides.
  const run = Date.now().toString(36);
  let counter = 0;
  const uniqueName = (prefix: string) => `${prefix}-${run}-${counter++}`.slice(0, 32);

  let mint: anchor.web3.PublicKey;

  // `realmOverride` lets a test pass an address that the client could not derive itself.
  const initRealm = (
    args: ReturnType<typeof validArgs>,
    tokenProgram = TOKEN_PROGRAM_ID,
    realmOverride?: anchor.web3.PublicKey
  ) => {
    const realm = realmOverride ?? realmPda(authority.publicKey, args.name);
    return program.methods
      .initializeRealm(args)
      .accountsPartial({
        authority: authority.publicKey,
        governanceMint: mint,
        realm,
        vault: vaultPda(realm),
        tokenProgram,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  };

  // Asserts the transaction fails with the given Anchor error code name.
  const expectErrorCode = async (promise: Promise<unknown>, code: string) => {
    let failure: any = null;
    try {
      await promise;
    } catch (e) {
      failure = e;
    }
    expect(failure, `expected ${code} but the call succeeded`).to.not.equal(null);
    expect(failure?.error?.errorCode?.code, String(failure)).to.equal(code);
  };

  const expectRejected = async (promise: Promise<unknown>) => {
    let rejected = false;
    try {
      await promise;
    } catch {
      rejected = true;
    }
    expect(rejected, "expected the call to be rejected").to.equal(true);
  };

  // Passes if the failure carries any of the given Anchor error codes.
  const expectOneOfCodes = async (promise: Promise<unknown>, codes: string[]) => {
    let failure: any = null;
    try {
      await promise;
    } catch (e) {
      failure = e;
    }
    expect(failure, `expected one of ${codes.join("/")} but the call succeeded`).to.not.equal(null);
    expect(codes, String(failure)).to.include(failure?.error?.errorCode?.code);
  };

  const voterPda = (realm: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("voter"), realm.toBuffer(), owner.toBuffer()],
      program.programId
    )[0];

  // Same confirmation level everywhere, so blockhash lookup and simulation agree.
  const confirmed = { commitment: "confirmed", preflightCommitment: "confirmed" } as const;

  // Sends instructions through the provider (the path the program calls already use).
  const sendIxs = (ixs: anchor.web3.TransactionInstruction[]) =>
    provider.sendAndConfirm(new anchor.web3.Transaction().add(...ixs), [], confirmed);

  // Creates a 9-decimals SPL mint whose mint authority is the test wallet.
  const newMint = async () => {
    const mintKeypair = Keypair.generate();
    const lamports = await getMinimumBalanceForRentExemptMint(provider.connection);
    await provider.sendAndConfirm(
      new anchor.web3.Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: authority.publicKey,
          newAccountPubkey: mintKeypair.publicKey,
          space: MINT_SIZE,
          lamports,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMint2Instruction(mintKeypair.publicKey, 9, authority.publicKey, null)
      ),
      [mintKeypair],
      confirmed
    );
    return mintKeypair.publicKey;
  };

  // Creates the associated token account of `owner` for `tokenMint` and mints `tokens` into it.
  // The test wallet pays and is the mint authority of every test mint.
  const makeAta = async (tokenMint: anchor.web3.PublicKey, owner: anchor.web3.PublicKey, tokens: number) => {
    const ata = getAssociatedTokenAddressSync(tokenMint, owner);
    const ixs = [createAssociatedTokenAccountInstruction(authority.publicKey, ata, owner, tokenMint)];
    if (tokens > 0) {
      ixs.push(createMintToInstruction(tokenMint, ata, authority.publicKey, tokens));
    }
    await sendIxs(ixs);
    return ata;
  };

  // A wallet with some SOL (funded by the test wallet, no airdrop) and `tokens` governance tokens.
  const newUser = async (tokens: number) => {
    const user = Keypair.generate();
    await sendIxs([
      SystemProgram.transfer({
        fromPubkey: authority.publicKey,
        toPubkey: user.publicKey,
        lamports: 0.1 * anchor.web3.LAMPORTS_PER_SOL,
      }),
    ]);
    const ata = await makeAta(mint, user.publicKey, tokens);
    return { user, ata };
  };
  type User = Awaited<ReturnType<typeof newUser>>;

  // Creates a fresh realm and returns its address.
  const newRealm = async (prefix: string) => {
    const args = validArgs(uniqueName(prefix));
    await initRealm(args);
    return realmPda(authority.publicKey, args.name);
  };

  const createVoter = (realm: anchor.web3.PublicKey, u: User) =>
    program.methods
      .createVoter()
      .accountsPartial({
        owner: u.user.publicKey,
        realm,
        voter: voterPda(realm, u.user.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([u.user])
      .rpc();

  type Overrides = {
    mint?: anchor.web3.PublicKey;
    ata?: anchor.web3.PublicKey;
    voter?: anchor.web3.PublicKey;
  };
  const tokenAccounts = (realm: anchor.web3.PublicKey, u: User, o: Overrides = {}) => ({
    owner: u.user.publicKey,
    realm,
    voter: o.voter ?? voterPda(realm, u.user.publicKey),
    governanceMint: o.mint ?? mint,
    vault: vaultPda(realm),
    ownerTokenAccount: o.ata ?? u.ata,
    tokenProgram: TOKEN_PROGRAM_ID,
  });
  const deposit = (realm: anchor.web3.PublicKey, u: User, amount: number, o: Overrides = {}) =>
    program.methods.deposit(new BN(amount)).accountsPartial(tokenAccounts(realm, u, o)).signers([u.user]).rpc();
  const withdraw = (realm: anchor.web3.PublicKey, u: User, amount: number, o: Overrides = {}) =>
    program.methods.withdraw(new BN(amount)).accountsPartial(tokenAccounts(realm, u, o)).signers([u.user]).rpc();

  const balance = async (account: anchor.web3.PublicKey) =>
    Number((await getAccount(provider.connection, account)).amount);

  before(async () => {
    // Test #1 setup: a plain SPL mint with 9 decimals, mint authority = test wallet.
    mint = await newMint();
  });

  // ---- plan section 10, test #1 ----
  describe("initialize_realm", () => {
    it("#1 creates the realm and a vault owned by the realm PDA", async () => {
      const args = validArgs(uniqueName("happy"));
      await initRealm(args);

      const realmKey = realmPda(authority.publicKey, args.name);
      const realm = await program.account.realm.fetch(realmKey);
      expect(realm.authority.toBase58()).to.equal(authority.publicKey.toBase58());
      expect(realm.governanceMint.toBase58()).to.equal(mint.toBase58());
      expect(realm.governanceTokenProgram.toBase58()).to.equal(TOKEN_PROGRAM_ID.toBase58());
      expect(realm.membershipMint.toBase58()).to.equal(PublicKey.default.toBase58());
      expect(realm.name).to.equal(args.name);
      expect(realm.quorumBps).to.equal(2_000);
      expect(realm.passThresholdBps).to.equal(5_000);
      expect(realm.maxActiveProposals).to.equal(3);
      expect(realm.proposalCount.toNumber()).to.equal(0);
      expect(realm.totalDeposited.toNumber()).to.equal(0);

      const vaultKey = vaultPda(realmKey);
      const vault = await getAccount(provider.connection, vaultKey);
      expect(vault.owner.toBase58()).to.equal(realmKey.toBase58());
      expect(vault.mint.toBase58()).to.equal(mint.toBase58());
      expect(vault.amount).to.equal(0n);
    });

    // ---- plan section 10, test #2 ----
    it("#2 rejects quorum_bps above 10_000 (InvalidBps)", async () => {
      await expectErrorCode(
        initRealm({ ...validArgs(uniqueName("bps")), quorumBps: 10_001 }),
        "InvalidBps"
      );
    });

    it("#2 rejects a pass threshold below 50% (InvalidBps)", async () => {
      await expectErrorCode(
        initRealm({ ...validArgs(uniqueName("thr")), passThresholdBps: 4_999 }),
        "InvalidBps"
      );
    });

    it("#2 rejects min_voting_secs > max_voting_secs (InvalidDuration)", async () => {
      await expectErrorCode(
        initRealm({
          ...validArgs(uniqueName("dur")),
          minVotingSecs: new BN(1_000),
          maxVotingSecs: new BN(10),
        }),
        "InvalidDuration"
      );
    });

    it("#2 rejects min_voting_secs = 0 (InvalidDuration)", async () => {
      await expectErrorCode(
        initRealm({ ...validArgs(uniqueName("zero")), minVotingSecs: new BN(0) }),
        "InvalidDuration"
      );
    });

    // Extra cases beyond the plan matrix.
    it("rejects creating the same realm twice (account already in use)", async () => {
      const args = validArgs(uniqueName("dup"));
      await initRealm(args);
      await expectRejected(initRealm(args));
    });

    it("rejects a name longer than 32 bytes", async () => {
      // The client cannot derive a PDA from a 33-byte seed, so pass the address of the
      // 32-byte prefix. The call must be rejected either way. This test only proves the
      // rejection; the StringTooLong rule itself is covered by the Rust unit tests.
      const longName = "x".repeat(33);
      const prefixRealm = realmPda(authority.publicKey, longName.slice(0, 32));
      await expectRejected(initRealm(validArgs(longName), TOKEN_PROGRAM_ID, prefixRealm));
    });

    it("rejects a token program that does not own the mint", async () => {
      // The exact error is UNVERIFIED: the vault init CPI may fail before the WrongMint constraint.
      await expectRejected(initRealm(validArgs(uniqueName("tp")), TOKEN_2022_PROGRAM_ID));
    });
  });

  // ---- plan section 10: create_voter ----
  describe("create_voter", () => {
    let realm: anchor.web3.PublicKey;
    before(async () => {
      realm = await newRealm("cv");
    });

    it("creates a voter record with zeroed state", async () => {
      const u = await newUser(0);
      await createVoter(realm, u);
      const voter = await program.account.voter.fetch(voterPda(realm, u.user.publicKey));
      expect(voter.realm.toBase58()).to.equal(realm.toBase58());
      expect(voter.owner.toBase58()).to.equal(u.user.publicKey.toBase58());
      expect(voter.delegate).to.equal(null);
      expect(voter.deposited.toNumber()).to.equal(0);
      expect(voter.lockUntil.toNumber()).to.equal(0);
      expect(voter.lastDepositAt.toNumber()).to.equal(0);
      expect(voter.activeProposals).to.equal(0);
      expect(voter.votesCast).to.equal(0);
    });

    it("rejects a second voter record for the same owner", async () => {
      const u = await newUser(0);
      await createVoter(realm, u);
      await expectRejected(createVoter(realm, u));
    });
  });

  // ---- plan section 10: deposit (tests #4, #5, #6) ----
  describe("deposit", () => {
    let realm: anchor.web3.PublicKey;
    let member: User;
    before(async () => {
      realm = await newRealm("dep");
      member = await newUser(10_000);
      await createVoter(realm, member);
    });

    it("#4 rejects a zero amount (ZeroAmount)", async () => {
      await expectErrorCode(deposit(realm, member, 0), "ZeroAmount");
    });

    it("moves tokens into the vault and credits voter and realm", async () => {
      const walletBefore = await balance(member.ata);
      await deposit(realm, member, 1_000);

      const voterKey = voterPda(realm, member.user.publicKey);
      const voter = await program.account.voter.fetch(voterKey);
      const realmAcc = await program.account.realm.fetch(realm);
      expect(voter.deposited.toNumber()).to.equal(1_000);
      expect(voter.lastDepositAt.toNumber()).to.be.greaterThan(0);
      expect(realmAcc.totalDeposited.toNumber()).to.equal(1_000);
      expect(await balance(vaultPda(realm))).to.equal(1_000);
      expect(await balance(member.ata)).to.equal(walletBefore - 1_000);
    });

    it("accumulates a second deposit and never moves last_deposit_at back", async () => {
      const voterKey = voterPda(realm, member.user.publicKey);
      const first = await program.account.voter.fetch(voterKey);
      await deposit(realm, member, 500);
      const second = await program.account.voter.fetch(voterKey);
      expect(second.deposited.toNumber()).to.equal(1_500);
      expect(second.lastDepositAt.toNumber()).to.be.at.least(first.lastDepositAt.toNumber());
      expect((await program.account.realm.fetch(realm)).totalDeposited.toNumber()).to.equal(1_500);
    });

    it("#5 rejects a token account of another mint (WrongMint / ConstraintTokenMint)", async () => {
      const otherMint = await newMint();
      const otherAta = await makeAta(otherMint, member.user.publicKey, 100);
      // Wrong mint account passed as the governance mint: the realm pins the right one.
      await expectOneOfCodes(deposit(realm, member, 10, { mint: otherMint, ata: otherAta }), [
        "WrongMint",
        "ConstraintTokenMint",
      ]);
      // Right mint account, but a token account of the other mint.
      await expectOneOfCodes(deposit(realm, member, 10, { ata: otherAta }), [
        "WrongMint",
        "ConstraintTokenMint",
      ]);
    });

    it("#6 rejects a deposit larger than the wallet balance (token program error)", async () => {
      await expectRejected(deposit(realm, member, 1_000_000));
    });

    it("rejects a depositor that has no voter record (AccountNotInitialized)", async () => {
      const stranger = await newUser(100);
      await expectErrorCode(deposit(realm, stranger, 10), "AccountNotInitialized");
    });
  });

  // ---- plan section 10: withdraw (test #15 needs proposals, comes later) ----
  describe("withdraw", () => {
    let realm: anchor.web3.PublicKey;
    let member: User;
    before(async () => {
      realm = await newRealm("wd");
      member = await newUser(5_000);
      await createVoter(realm, member);
      await deposit(realm, member, 2_000);
    });

    it("rejects a zero amount (ZeroAmount)", async () => {
      await expectErrorCode(withdraw(realm, member, 0), "ZeroAmount");
    });

    it("rejects more than the deposited balance (InsufficientDeposit)", async () => {
      await expectErrorCode(withdraw(realm, member, 2_001), "InsufficientDeposit");
    });

    it("rejects withdrawing from someone else's voter record (ConstraintSeeds)", async () => {
      const stranger = await newUser(0);
      await expectErrorCode(
        withdraw(realm, stranger, 100, { voter: voterPda(realm, member.user.publicKey) }),
        "ConstraintSeeds"
      );
    });

    it("withdraws part of the deposit back to the wallet", async () => {
      const walletBefore = await balance(member.ata);
      await withdraw(realm, member, 500);

      const voter = await program.account.voter.fetch(voterPda(realm, member.user.publicKey));
      expect(voter.deposited.toNumber()).to.equal(1_500);
      expect((await program.account.realm.fetch(realm)).totalDeposited.toNumber()).to.equal(1_500);
      expect(await balance(vaultPda(realm))).to.equal(1_500);
      expect(await balance(member.ata)).to.equal(walletBefore + 500);
    });

    it("withdraws the full remaining balance", async () => {
      await withdraw(realm, member, 1_500);
      const voter = await program.account.voter.fetch(voterPda(realm, member.user.publicKey));
      expect(voter.deposited.toNumber()).to.equal(0);
      expect(await balance(vaultPda(realm))).to.equal(0);
    });
  });
});

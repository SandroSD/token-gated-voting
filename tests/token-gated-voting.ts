import * as anchor from "@anchor-lang/core";
import { Program } from "@anchor-lang/core";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createAssociatedTokenAccountInstruction,
  createInitializeMint2Instruction,
  createInitializeNonTransferableMintInstruction,
  createInitializePermanentDelegateInstruction,
  createMintToInstruction,
  createTransferCheckedInstruction,
  ExtensionType,
  getAccount,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
  getMintLen,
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
    realmOverride?: anchor.web3.PublicKey,
    governanceMint: anchor.web3.PublicKey = mint
  ) => {
    const realm = realmOverride ?? realmPda(authority.publicKey, args.name);
    return program.methods
      .initializeRealm(args)
      .accountsPartial({
        authority: authority.publicKey,
        governanceMint,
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

  // Creates a Token-2022 mint with the given extensions. `initExtensions` returns the extension
  // initialisation instructions; they must come before the mint initialisation.
  const newMint2022 = async (
    extensions: ExtensionType[],
    initExtensions: (mint: anchor.web3.PublicKey) => anchor.web3.TransactionInstruction[],
    decimals = 9,
    mintAuthority: anchor.web3.PublicKey = authority.publicKey
  ) => {
    const mintKeypair = Keypair.generate();
    const space = getMintLen(extensions);
    const lamports = await provider.connection.getMinimumBalanceForRentExemption(space);
    await provider.sendAndConfirm(
      new anchor.web3.Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: authority.publicKey,
          newAccountPubkey: mintKeypair.publicKey,
          space,
          lamports,
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        ...initExtensions(mintKeypair.publicKey),
        createInitializeMint2Instruction(
          mintKeypair.publicKey,
          decimals,
          mintAuthority,
          null,
          TOKEN_2022_PROGRAM_ID
        )
      ),
      [mintKeypair],
      confirmed
    );
    return mintKeypair.publicKey;
  };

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

  // Gated realms: realm address -> badge mint. The helpers use it to pass the member's badge
  // account to create_voter and cast_vote; realms that are not in the map pass `null`.
  const gates = new Map<string, anchor.web3.PublicKey>();
  const badgeAta = (badgeMint: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) =>
    getAssociatedTokenAddressSync(badgeMint, owner, false, TOKEN_2022_PROGRAM_ID);
  const memberBadgeFor = (realm: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) => {
    const badgeMint = gates.get(realm.toBase58());
    return badgeMint ? badgeAta(badgeMint, owner) : null;
  };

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
        memberBadge: memberBadgeFor(realm, u.user.publicKey),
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

  const proposalPda = (realm: anchor.web3.PublicKey, id: number) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("proposal"), realm.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)],
      program.programId
    )[0];

  // Realm with overridden parameters (everything else as in `validArgs`).
  const newRealmWith = async (prefix: string, overrides: Partial<ReturnType<typeof validArgs>> = {}) => {
    const args = { ...validArgs(uniqueName(prefix)), ...overrides };
    await initRealm(args);
    return realmPda(authority.publicKey, args.name);
  };

  // A user with a voter record and `deposited` tokens in the vault.
  const newMember = async (realm: anchor.web3.PublicKey, deposited: number) => {
    const u = await newUser(Math.max(deposited, 1) * 2);
    await createVoter(realm, u);
    if (deposited > 0) await deposit(realm, u, deposited);
    return u;
  };

  const createProposal = (
    realm: anchor.web3.PublicKey,
    u: User,
    id: number,
    o: { title?: string; uri?: string; secs?: number; mode?: object } = {}
  ) =>
    program.methods
      .createProposal(
        o.title ?? "Fund the next workshop",
        o.uri ?? "ipfs://example",
        Array(32).fill(7),
        new BN(o.secs ?? 3_600),
        (o.mode ?? { linear: {} }) as any
      )
      .accountsPartial({
        proposer: u.user.publicKey,
        realm,
        voter: voterPda(realm, u.user.publicKey),
        proposal: proposalPda(realm, id),
        systemProgram: SystemProgram.programId,
      })
      .signers([u.user])
      .rpc();

  const activateProposal = (realm: anchor.web3.PublicKey, signer: User, id: number) =>
    program.methods
      .activateProposal()
      .accountsPartial({ proposer: signer.user.publicKey, realm, proposal: proposalPda(realm, id) })
      .signers([signer.user])
      .rpc();

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const voteRecordPda = (proposal: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("vote"), proposal.toBuffer(), owner.toBuffer()],
      program.programId
    )[0];

  // `signer` signs; `owner` is whose deposit votes (defaults to the signer).
  const castVote = (
    realm: anchor.web3.PublicKey,
    id: number,
    signer: User,
    choice: "yes" | "no" | "abstain",
    owner: User = signer
  ) => {
    const proposal = proposalPda(realm, id);
    return program.methods
      .castVote({ [choice]: {} } as any)
      .accountsPartial({
        signer: signer.user.publicKey,
        realm,
        voter: voterPda(realm, owner.user.publicKey),
        proposal,
        voteRecord: voteRecordPda(proposal, owner.user.publicKey),
        memberBadge: memberBadgeFor(realm, owner.user.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([signer.user])
      .rpc();
  };

  const castVoteIx = (
    realm: anchor.web3.PublicKey,
    id: number,
    signer: User,
    choice: "yes" | "no" | "abstain",
    owner: User = signer
  ) => {
    const proposal = proposalPda(realm, id);
    return program.methods
      .castVote({ [choice]: {} } as any)
      .accountsPartial({
        signer: signer.user.publicKey,
        realm,
        voter: voterPda(realm, owner.user.publicKey),
        proposal,
        voteRecord: voteRecordPda(proposal, owner.user.publicKey),
        memberBadge: memberBadgeFor(realm, owner.user.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .instruction();
  };

  // Creates proposal `id`, then activates it and casts every vote in ONE transaction. All the
  // instructions run in the same slot, so the voting window cannot close in between, whatever the
  // speed of the validator clock. The window is short (2s) so that finalizing is quick afterwards.
  const openAndVote = async (
    realm: anchor.web3.PublicKey,
    proposer: User,
    id: number,
    votes: [User, "yes" | "no" | "abstain"][],
    secs = 2
  ) => {
    await createProposal(realm, proposer, id, { secs });
    const activate = await program.methods
      .activateProposal()
      .accountsPartial({ proposer: proposer.user.publicKey, realm, proposal: proposalPda(realm, id) })
      .instruction();
    const voteIxs = await Promise.all(votes.map(([u, c]) => castVoteIx(realm, id, u, c)));
    const keys = [proposer, ...votes.map(([u]) => u)].map((u) => u.user);
    const signers = keys.filter((k, i) => keys.findIndex((x) => x.publicKey.equals(k.publicKey)) === i);
    return provider.sendAndConfirm(
      new anchor.web3.Transaction().add(activate, ...voteIxs),
      signers,
      confirmed
    );
  };

  // Creates and activates proposal `id` in one go.
  const openProposal = async (
    realm: anchor.web3.PublicKey,
    proposer: User,
    id: number,
    o: { secs?: number; mode?: object } = {}
  ) => {
    await createProposal(realm, proposer, id, o);
    await activateProposal(realm, proposer, id);
  };

  const finalizeProposal = (
    realm: anchor.web3.PublicKey,
    id: number,
    proposer: User,
    caller: anchor.web3.Keypair
  ) =>
    program.methods
      .finalizeProposal()
      .accountsPartial({
        caller: caller.publicKey,
        realm,
        proposal: proposalPda(realm, id),
        proposerVoter: voterPda(realm, proposer.user.publicKey),
      })
      .signers([caller])
      .rpc();

  const cancelProposal = (
    realm: anchor.web3.PublicKey,
    id: number,
    proposer: User,
    signer: anchor.web3.Keypair
  ) =>
    program.methods
      .cancelProposal()
      .accountsPartial({
        signer: signer.publicKey,
        realm,
        proposal: proposalPda(realm, id),
        proposerVoter: voterPda(realm, proposer.user.publicKey),
      })
      .signers([signer])
      .rpc();

  // Realm with a 40% quorum and 1s minimum voting time, for the finalize scenarios.
  const shortRealm = (prefix: string) =>
    newRealmWith(prefix, { minVotingSecs: new BN(1), quorumBps: 4_000, passThresholdBps: 5_000 });

  // Waits until the ON-CHAIN clock passes the end of a proposal's voting window. In the runs seen so
  // far the local validator's clock did not follow wall time, so a fixed sleep is not reliable.
  const waitForEnd = async (realm: anchor.web3.PublicKey, id: number) => {
    const p = await program.account.proposal.fetch(proposalPda(realm, id));
    const target = p.votingEndsAt.toNumber();
    const wallStart = Date.now();
    let chainStart: number | null = null;
    for (let i = 0; i < 400; i++) {
      const slot = await provider.connection.getSlot("confirmed");
      const t = await provider.connection.getBlockTime(slot);
      if (t !== null) {
        if (chainStart === null) chainStart = t;
        if (t >= target) {
          console.log(
            `      [clock] chain advanced ${t - chainStart}s in ${Date.now() - wallStart}ms of wall time`
          );
          return;
        }
      }
      await sleep(250);
    }
    throw new Error("the on-chain clock never reached the end of the voting window");
  };

  const stateOf = async (realm: anchor.web3.PublicKey, id: number) =>
    (await program.account.proposal.fetch(proposalPda(realm, id))).state;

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

    it("accepts a Token-2022 governance mint with no extensions", async () => {
      const mint2022 = await newMint2022([], () => []);
      const name = uniqueName("t22");
      await initRealm(validArgs(name), TOKEN_2022_PROGRAM_ID, undefined, mint2022);
      const realm = await program.account.realm.fetch(realmPda(authority.publicKey, name));
      expect(realm.governanceMint.toBase58()).to.equal(mint2022.toBase58());
      expect(realm.governanceTokenProgram.toBase58()).to.equal(TOKEN_2022_PROGRAM_ID.toBase58());
    });

    it("rejects a governance mint with a permanent delegate (UnsupportedMintExtension)", async () => {
      const risky = await newMint2022([ExtensionType.PermanentDelegate], (m) => [
        createInitializePermanentDelegateInstruction(m, authority.publicKey, TOKEN_2022_PROGRAM_ID),
      ]);
      await expectErrorCode(
        initRealm(validArgs(uniqueName("pd")), TOKEN_2022_PROGRAM_ID, undefined, risky),
        "UnsupportedMintExtension"
      );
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

  // ---- plan section 10: create_proposal (tests #7, #8, #9) ----
  describe("create_proposal", () => {
    it("creates a Draft proposal, snapshots the parameters and counts it as active", async () => {
      const realm = await newRealm("cp");
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);

      const proposal = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(proposal.state).to.deep.equal({ draft: {} });
      expect(proposal.weightMode).to.deep.equal({ linear: {} });
      expect(proposal.id.toNumber()).to.equal(0);
      expect(proposal.proposer.toBase58()).to.equal(m.user.publicKey.toBase58());
      expect(proposal.title).to.equal("Fund the next workshop");
      expect(proposal.votingSecs.toNumber()).to.equal(3_600);
      expect(proposal.votingStartsAt.toNumber()).to.equal(0);
      expect(proposal.quorumBps).to.equal(2_000);
      expect(proposal.passThresholdBps).to.equal(5_000);
      expect(proposal.yesWeight.toNumber()).to.equal(0);
      expect(proposal.voteCount).to.equal(0);

      expect((await program.account.realm.fetch(realm)).proposalCount.toNumber()).to.equal(1);
      const voter = await program.account.voter.fetch(voterPda(realm, m.user.publicKey));
      expect(voter.activeProposals).to.equal(1);
    });

    it("assigns consecutive ids", async () => {
      const realm = await newRealm("cpid");
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);
      await createProposal(realm, m, 1);
      expect((await program.account.proposal.fetch(proposalPda(realm, 1))).id.toNumber()).to.equal(1);
    });

    it("#7 rejects a proposer below the minimum weight (BelowProposalThreshold)", async () => {
      const realm = await newRealm("cpmin");
      const poor = await newMember(realm, 999);
      await expectErrorCode(createProposal(realm, poor, 0), "BelowProposalThreshold");
      const none = await newMember(realm, 0);
      await expectErrorCode(createProposal(realm, none, 0), "BelowProposalThreshold");
    });

    it("#8 rejects more open proposals than the realm allows (TooManyActiveProposals)", async () => {
      const realm = await newRealm("cpmax"); // maxActiveProposals = 3
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);
      await createProposal(realm, m, 1);
      await createProposal(realm, m, 2);
      await expectErrorCode(createProposal(realm, m, 3), "TooManyActiveProposals");
    });

    it("#9 rejects a title longer than 64 bytes and an empty title (StringTooLong)", async () => {
      const realm = await newRealm("cptit");
      const m = await newMember(realm, 2_000);
      await expectErrorCode(createProposal(realm, m, 0, { title: "t".repeat(65) }), "StringTooLong");
      await expectErrorCode(createProposal(realm, m, 0, { title: "" }), "StringTooLong");
    });

    it("rejects a URI longer than 128 bytes (StringTooLong)", async () => {
      const realm = await newRealm("cpuri");
      const m = await newMember(realm, 2_000);
      await expectErrorCode(createProposal(realm, m, 0, { uri: "u".repeat(129) }), "StringTooLong");
    });

    it("#9 rejects a duration outside the realm range (InvalidDuration)", async () => {
      const realm = await newRealm("cpdur"); // 60s to 7 days
      const m = await newMember(realm, 2_000);
      await expectErrorCode(createProposal(realm, m, 0, { secs: 59 }), "InvalidDuration");
      await expectErrorCode(createProposal(realm, m, 0, { secs: 7 * 24 * 3600 + 1 }), "InvalidDuration");
    });

    it("blocks withdrawals while the proposer has an open proposal (TokensLocked)", async () => {
      const realm = await newRealm("cplock");
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);
      await expectErrorCode(withdraw(realm, m, 100), "TokensLocked");
    });
  });

  // ---- plan section 10: activate_proposal (test #10) ----
  describe("activate_proposal", () => {
    it("moves a Draft to Active with the voting window and quorum base", async () => {
      const realm = await newRealm("ap");
      const m = await newMember(realm, 2_000);
      await newMember(realm, 3_000); // total deposited becomes 5_000
      await createProposal(realm, m, 0, { secs: 120 });
      await activateProposal(realm, m, 0);

      const p = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(p.state).to.deep.equal({ active: {} });
      expect(p.votingStartsAt.toNumber()).to.be.greaterThan(0);
      expect(p.votingEndsAt.toNumber()).to.equal(p.votingStartsAt.toNumber() + 120);
      expect(p.quorumBase.toNumber()).to.equal(5_000);
    });

    it("#10 rejects activation by someone who is not the proposer (Unauthorized)", async () => {
      const realm = await newRealm("apun");
      const m = await newMember(realm, 2_000);
      const stranger = await newUser(0);
      await createProposal(realm, m, 0);
      await expectErrorCode(activateProposal(realm, stranger, 0), "Unauthorized");
    });

    it("rejects activating twice (InvalidState)", async () => {
      const realm = await newRealm("ap2");
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);
      await activateProposal(realm, m, 0);
      await expectErrorCode(activateProposal(realm, m, 0), "InvalidState");
    });

    it("rejects activation when nothing is deposited in the realm (NoWeight)", async () => {
      const realm = await newRealmWith("apnw", { minWeightToPropose: new BN(0) });
      const m = await newMember(realm, 0);
      await createProposal(realm, m, 0);
      await expectErrorCode(activateProposal(realm, m, 0), "NoWeight");
    });
  });

  // ---- plan section 10: cast_vote (tests #11 to #15) ----
  describe("cast_vote", () => {
    it("#11 rejects a vote on a Draft proposal (InvalidState)", async () => {
      const realm = await newRealm("cv11");
      const m = await newMember(realm, 2_000);
      await createProposal(realm, m, 0);
      await expectErrorCode(castVote(realm, 0, m, "yes"), "InvalidState");
    });

    it("#12 linear votes land in the right tally and count raw tokens for quorum", async () => {
      const realm = await newRealm("cv12");
      const a = await newMember(realm, 2_000);
      const b = await newMember(realm, 3_000);
      const c = await newMember(realm, 1_000);
      await openProposal(realm, a, 0);

      await castVote(realm, 0, a, "yes");
      await castVote(realm, 0, b, "no");
      await castVote(realm, 0, c, "abstain");

      const p = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(p.yesWeight.toNumber()).to.equal(2_000);
      expect(p.noWeight.toNumber()).to.equal(3_000);
      expect(p.abstainWeight.toNumber()).to.equal(1_000);
      expect(p.participatingRaw.toNumber()).to.equal(6_000);
      expect(p.voteCount).to.equal(3);

      const record = await program.account.voteRecord.fetch(voteRecordPda(proposalPda(realm, 0), a.user.publicKey));
      expect(record.choice).to.deep.equal({ yes: {} });
      expect(record.rawAmount.toNumber()).to.equal(2_000);
      expect(record.weight.toNumber()).to.equal(2_000);
      expect(record.changeCount).to.equal(0);

      const voter = await program.account.voter.fetch(voterPda(realm, a.user.publicKey));
      expect(voter.votesCast).to.equal(1);
      expect(voter.lockUntil.toNumber()).to.equal(p.votingEndsAt.toNumber());
    });

    it("#13 rejects voting twice on the same proposal (record already in use)", async () => {
      const realm = await newRealm("cv13");
      const m = await newMember(realm, 2_000);
      await openProposal(realm, m, 0);
      await castVote(realm, 0, m, "yes");
      await expectRejected(castVote(realm, 0, m, "no"));
      const p = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(p.voteCount).to.equal(1);
    });

    it("#14 rejects a vote after the voting window ended (VotingEnded)", async () => {
      const realm = await newRealmWith("cv14", { minVotingSecs: new BN(1) });
      const m = await newMember(realm, 2_000);
      await openProposal(realm, m, 0, { secs: 2 });
      await sleep(3_500);
      await expectErrorCode(castVote(realm, 0, m, "yes"), "VotingEnded");
    });

    it("#15 keeps the tokens locked after voting (TokensLocked)", async () => {
      const realm = await newRealm("cv15");
      const m = await newMember(realm, 2_000);
      await openProposal(realm, m, 0);
      await castVote(realm, 0, m, "yes");
      await expectErrorCode(withdraw(realm, m, 100), "TokensLocked");
    });

    it("rejects a signer who is neither the owner nor a delegate (Unauthorized)", async () => {
      const realm = await newRealm("cvun");
      const m = await newMember(realm, 2_000);
      const stranger = await newUser(0);
      await openProposal(realm, m, 0);
      await expectErrorCode(castVote(realm, 0, stranger, "yes", m), "Unauthorized");
    });

    it("rejects a deposit made after voting opened (DepositTooLate)", async () => {
      const realm = await newRealm("cvlate");
      const m = await newMember(realm, 2_000);
      await openProposal(realm, m, 0);
      await sleep(2_000); // clock resolution is one second
      await deposit(realm, m, 500);
      await expectErrorCode(castVote(realm, 0, m, "yes"), "DepositTooLate");
    });

    it("rejects a voter with no deposit (NoWeight)", async () => {
      const realm = await newRealm("cvnw");
      const funded = await newMember(realm, 2_000);
      const empty = await newMember(realm, 0);
      await openProposal(realm, funded, 0);
      await expectErrorCode(castVote(realm, 0, empty, "yes"), "NoWeight");
    });

    it("quadratic mode weighs the vote by the square root of the deposit", async () => {
      const realm = await newRealm("cvq");
      const whale = await newMember(realm, 10_000);
      await openProposal(realm, whale, 0, { mode: { quadratic: {} } });
      await castVote(realm, 0, whale, "yes");
      const p = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(p.yesWeight.toNumber()).to.equal(100); // isqrt(10_000)
      expect(p.participatingRaw.toNumber()).to.equal(10_000); // quorum still counts raw tokens
      const record = await program.account.voteRecord.fetch(voteRecordPda(proposalPda(realm, 0), whale.user.publicKey));
      expect(record.rawAmount.toNumber()).to.equal(10_000);
      expect(record.weight.toNumber()).to.equal(100);
    });
  });

  // ---- plan section 10: finalize_proposal (tests #17 to #21) ----
  describe("finalize_proposal", () => {
    it("#17 rejects finalizing before the end (VotingNotEnded)", async () => {
      const realm = await shortRealm("f17");
      const a = await newMember(realm, 2_000);
      await openProposal(realm, a, 0, { secs: 60 });
      await expectErrorCode(finalizeProposal(realm, 0, a, a.user), "VotingNotEnded");
    });

    it("#18 lets a random wallet finalize after the end, and frees the proposer", async () => {
      const realm = await shortRealm("f18");
      const a = await newMember(realm, 6_000);
      const b = await newMember(realm, 2_000);
      const random = await newUser(0);
      await openAndVote(realm, a, 0, [[a, "yes"], [b, "no"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, random.user);

      expect(await stateOf(realm, 0)).to.deep.equal({ succeeded: {} });
      const voter = await program.account.voter.fetch(voterPda(realm, a.user.publicKey));
      expect(voter.activeProposals).to.equal(0);
      // The vote lock expired with the voting window, so the tokens can leave again.
      await withdraw(realm, a, 6_000);
    });

    it("#19 rejects finalizing twice and voting after the result (InvalidState)", async () => {
      const realm = await shortRealm("f19");
      const a = await newMember(realm, 6_000);
      await openAndVote(realm, a, 0, [[a, "yes"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);
      await expectErrorCode(finalizeProposal(realm, 0, a, a.user), "InvalidState");
      const late = await newMember(realm, 1_000);
      await expectErrorCode(castVote(realm, 0, late, "yes"), "InvalidState");
    });

    it("#20 quorum not met is Defeated even with only yes votes", async () => {
      const realm = await shortRealm("f20q");
      const a = await newMember(realm, 2_000); // 20% of 10_000, quorum is 40%
      await newMember(realm, 8_000);
      await openAndVote(realm, a, 0, [[a, "yes"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);
      expect(await stateOf(realm, 0)).to.deep.equal({ defeated: {} });
    });

    it("#20 quorum met with a majority is Succeeded", async () => {
      const realm = await shortRealm("f20s");
      const a = await newMember(realm, 6_000);
      const b = await newMember(realm, 2_000);
      await newMember(realm, 2_000);
      await openAndVote(realm, a, 0, [[a, "yes"], [b, "no"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);
      expect(await stateOf(realm, 0)).to.deep.equal({ succeeded: {} });
    });

    it("#20 a tie is Defeated", async () => {
      const realm = await shortRealm("f20t");
      const a = await newMember(realm, 3_000);
      const b = await newMember(realm, 3_000);
      await newMember(realm, 4_000);
      await openAndVote(realm, a, 0, [[a, "yes"], [b, "no"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);
      expect(await stateOf(realm, 0)).to.deep.equal({ defeated: {} });
    });

    it("#21 abstain counts toward quorum but not toward the ratio", async () => {
      const realm = await shortRealm("f21");
      const a = await newMember(realm, 1_000);
      const b = await newMember(realm, 5_000);
      await newMember(realm, 4_000);
      await openAndVote(realm, a, 0, [[a, "yes"], [b, "abstain"]]);
      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);

      const p = await program.account.proposal.fetch(proposalPda(realm, 0));
      expect(p.state).to.deep.equal({ succeeded: {} }); // 60% took part, yes beat no 1_000 to 0
      expect(p.abstainWeight.toNumber()).to.equal(5_000);
      expect(p.participatingRaw.toNumber()).to.equal(6_000);
    });
  });

  // ---- plan section 10: cancel_proposal (test #26) ----
  describe("cancel_proposal", () => {
    it("lets the proposer cancel a Draft and frees the slot", async () => {
      const realm = await newRealm("c1");
      const a = await newMember(realm, 2_000);
      await createProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, a.user);
      expect(await stateOf(realm, 0)).to.deep.equal({ cancelled: {} });
      const voter = await program.account.voter.fetch(voterPda(realm, a.user.publicKey));
      expect(voter.activeProposals).to.equal(0);
      await withdraw(realm, a, 100); // nothing locks the tokens any more
    });

    it("lets the realm authority cancel a Draft", async () => {
      const realm = await newRealm("c2");
      const a = await newMember(realm, 2_000);
      await createProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, authority);
      expect(await stateOf(realm, 0)).to.deep.equal({ cancelled: {} });
    });

    it("#26 rejects a stranger (Unauthorized)", async () => {
      const realm = await newRealm("c3");
      const a = await newMember(realm, 2_000);
      const stranger = await newUser(0);
      await createProposal(realm, a, 0);
      await expectErrorCode(cancelProposal(realm, 0, a, stranger.user), "Unauthorized");
    });

    it("lets the proposer cancel an Active proposal with no votes", async () => {
      const realm = await newRealm("c4");
      const a = await newMember(realm, 2_000);
      await openProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, a.user);
      expect(await stateOf(realm, 0)).to.deep.equal({ cancelled: {} });
    });

    it("blocks the proposer once there are votes (HasVotes) but not the authority", async () => {
      const realm = await newRealm("c5");
      const a = await newMember(realm, 2_000);
      await openProposal(realm, a, 0);
      await castVote(realm, 0, a, "yes");
      await expectErrorCode(cancelProposal(realm, 0, a, a.user), "HasVotes");
      await cancelProposal(realm, 0, a, authority);
      expect(await stateOf(realm, 0)).to.deep.equal({ cancelled: {} });
    });

    it("rejects cancelling twice and voting on a cancelled proposal (InvalidState)", async () => {
      const realm = await newRealm("c6");
      const a = await newMember(realm, 2_000);
      await openProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, a.user);
      await expectErrorCode(cancelProposal(realm, 0, a, a.user), "InvalidState");
      await expectErrorCode(castVote(realm, 0, a, "yes"), "InvalidState");
    });

    it("rejects the authority cancelling after the voting window (VotingEnded)", async () => {
      const realm = await shortRealm("c7");
      const a = await newMember(realm, 2_000);
      await openProposal(realm, a, 0, { secs: 2 });
      await waitForEnd(realm, 0);
      await expectErrorCode(cancelProposal(realm, 0, a, authority), "VotingEnded");
    });
  });

  // ---- membership badge: enable_membership_gate, issue_membership, revoke_membership ----
  describe("membership badge", () => {
    // Badge mint: Token-2022, 0 decimals, NonTransferable, the realm is the permanent delegate.
    const newBadgeMint = (realm: anchor.web3.PublicKey, mintAuthority = realm) =>
      newMint2022(
        [ExtensionType.NonTransferable, ExtensionType.PermanentDelegate],
        (m) => [
          createInitializeNonTransferableMintInstruction(m, TOKEN_2022_PROGRAM_ID),
          createInitializePermanentDelegateInstruction(m, realm, TOKEN_2022_PROGRAM_ID),
        ],
        0,
        mintAuthority
      );

    const enableGate = (
      realm: anchor.web3.PublicKey,
      badgeMint: anchor.web3.PublicKey,
      signer: anchor.web3.Keypair = authority
    ) =>
      program.methods
        .enableMembershipGate()
        .accountsPartial({ authority: signer.publicKey, realm, membershipMint: badgeMint })
        .signers(signer === authority ? [] : [signer])
        .rpc();

    const issue = async (
      realm: anchor.web3.PublicKey,
      badgeMint: anchor.web3.PublicKey,
      member: anchor.web3.PublicKey,
      signer: anchor.web3.Keypair = authority
    ) => {
      const ata = badgeAta(badgeMint, member);
      await sendIxs([
        createAssociatedTokenAccountIdempotentInstruction(
          authority.publicKey,
          ata,
          member,
          badgeMint,
          TOKEN_2022_PROGRAM_ID
        ),
      ]);
      return program.methods
        .issueMembership()
        .accountsPartial({
          authority: signer.publicKey,
          realm,
          membershipMint: badgeMint,
          member,
          memberBadge: ata,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .signers(signer === authority ? [] : [signer])
        .rpc();
    };

    const revoke = (
      realm: anchor.web3.PublicKey,
      badgeMint: anchor.web3.PublicKey,
      member: anchor.web3.PublicKey,
      signer: anchor.web3.Keypair = authority
    ) =>
      program.methods
        .revokeMembership()
        .accountsPartial({
          authority: signer.publicKey,
          realm,
          membershipMint: badgeMint,
          member,
          memberBadge: badgeAta(badgeMint, member),
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .signers(signer === authority ? [] : [signer])
        .rpc();

    const badgeAmount = async (badgeMint: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) =>
      (
        await getAccount(
          provider.connection,
          badgeAta(badgeMint, owner),
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        )
      ).amount;

    // A realm whose gate is already enabled.
    const newGatedRealm = async (prefix: string) => {
      const realm = await newRealm(prefix);
      const badgeMint = await newBadgeMint(realm);
      await enableGate(realm, badgeMint);
      gates.set(realm.toBase58(), badgeMint);
      return { realm, badgeMint };
    };

    // A member who holds a badge, has a voter record and `deposited` tokens in the vault.
    const newBadgedMember = async (
      realm: anchor.web3.PublicKey,
      badgeMint: anchor.web3.PublicKey,
      deposited: number
    ) => {
      const u = await newUser(Math.max(deposited, 1) * 2);
      await issue(realm, badgeMint, u.user.publicKey);
      await createVoter(realm, u);
      if (deposited > 0) await deposit(realm, u, deposited);
      return u;
    };

    it("enables the gate with a valid badge mint", async () => {
      const realm = await newRealm("g1");
      const badgeMint = await newBadgeMint(realm);
      await enableGate(realm, badgeMint);
      const data = await program.account.realm.fetch(realm);
      expect(data.membershipMint.toBase58()).to.equal(badgeMint.toBase58());
    });

    it("rejects a stranger enabling the gate (Unauthorized)", async () => {
      const realm = await newRealm("g2");
      const badgeMint = await newBadgeMint(realm);
      const stranger = Keypair.generate();
      await expectErrorCode(enableGate(realm, badgeMint, stranger), "Unauthorized");
    });

    it("rejects a classic SPL mint as the badge (WrongMint)", async () => {
      const realm = await newRealm("g3");
      await expectErrorCode(enableGate(realm, mint), "WrongMint");
    });

    it("rejects a Token-2022 mint that is not non-transferable (WrongMint)", async () => {
      const realm = await newRealm("g4");
      const open = await newMint2022([ExtensionType.PermanentDelegate], (m) => [
        createInitializePermanentDelegateInstruction(m, realm, TOKEN_2022_PROGRAM_ID),
      ], 0, realm);
      await expectErrorCode(enableGate(realm, open), "WrongMint");
    });

    it("rejects a badge mint that the realm does not control (WrongMint)", async () => {
      const realm = await newRealm("g5");
      const foreign = await newBadgeMint(realm, authority.publicKey);
      await expectErrorCode(enableGate(realm, foreign), "WrongMint");
    });

    it("rejects enabling the gate twice (InvalidState)", async () => {
      const realm = await newRealm("g6");
      await enableGate(realm, await newBadgeMint(realm));
      await expectErrorCode(enableGate(realm, await newBadgeMint(realm)), "InvalidState");
    });

    it("issues one badge; a stranger cannot (Unauthorized); a second badge is rejected (InvalidState)", async () => {
      const { realm, badgeMint } = await newGatedRealm("m1");
      const member = Keypair.generate().publicKey;
      const stranger = Keypair.generate();
      await expectErrorCode(issue(realm, badgeMint, member, stranger), "Unauthorized");
      await issue(realm, badgeMint, member);
      expect(Number(await badgeAmount(badgeMint, member))).to.equal(1);
      await expectErrorCode(issue(realm, badgeMint, member), "InvalidState");
    });

    it("revokes a badge; a second revoke (NotAMember) and a stranger (Unauthorized) are rejected", async () => {
      const { realm, badgeMint } = await newGatedRealm("m2");
      const member = Keypair.generate().publicKey;
      await issue(realm, badgeMint, member);
      await expectErrorCode(revoke(realm, badgeMint, member, Keypair.generate()), "Unauthorized");
      await revoke(realm, badgeMint, member);
      expect(Number(await badgeAmount(badgeMint, member))).to.equal(0);
      await expectErrorCode(revoke(realm, badgeMint, member), "NotAMember");
    });

    it("#31 a badge cannot be transferred", async () => {
      const { realm, badgeMint } = await newGatedRealm("m3");
      const holder = await newUser(0);
      await issue(realm, badgeMint, holder.user.publicKey);
      const other = Keypair.generate().publicKey;
      const otherAta = badgeAta(badgeMint, other);
      await sendIxs([
        createAssociatedTokenAccountIdempotentInstruction(
          authority.publicKey,
          otherAta,
          other,
          badgeMint,
          TOKEN_2022_PROGRAM_ID
        ),
      ]);
      // The exact error is UNVERIFIED (the token program rejects it); only the rejection is asserted.
      await expectRejected(
        provider.sendAndConfirm(
          new anchor.web3.Transaction().add(
            createTransferCheckedInstruction(
              badgeAta(badgeMint, holder.user.publicKey),
              badgeMint,
              otherAta,
              holder.user.publicKey,
              1,
              0,
              [],
              TOKEN_2022_PROGRAM_ID
            )
          ),
          [holder.user],
          confirmed
        )
      );
    });

    it("#3 create_voter without a badge is rejected (NotAMember); with a badge it works", async () => {
      const { realm, badgeMint } = await newGatedRealm("v1");
      const u = await newUser(0);
      // No badge account at all.
      await expectErrorCode(
        program.methods
          .createVoter()
          .accountsPartial({
            owner: u.user.publicKey,
            realm,
            voter: voterPda(realm, u.user.publicKey),
            memberBadge: null,
            systemProgram: SystemProgram.programId,
          })
          .signers([u.user])
          .rpc(),
        "NotAMember"
      );
      // A badge account that holds nothing.
      await sendIxs([
        createAssociatedTokenAccountIdempotentInstruction(
          authority.publicKey,
          badgeAta(badgeMint, u.user.publicKey),
          u.user.publicKey,
          badgeMint,
          TOKEN_2022_PROGRAM_ID
        ),
      ]);
      await expectErrorCode(createVoter(realm, u), "NotAMember");
      // Once the badge is issued, the helper (which passes the badge account) succeeds.
      await issue(realm, badgeMint, u.user.publicKey);
      await createVoter(realm, u);
      const voter = await program.account.voter.fetch(voterPda(realm, u.user.publicKey));
      expect(voter.owner.toBase58()).to.equal(u.user.publicKey.toBase58());
    });

    it("#30 a revoked member cannot vote but can still withdraw", async () => {
      const { realm, badgeMint } = await newGatedRealm("v2");
      const proposer = await newBadgedMember(realm, badgeMint, 5_000);
      const other = await newBadgedMember(realm, badgeMint, 3_000);
      await openProposal(realm, proposer, 0, { secs: 3_600 });
      await castVote(realm, 0, proposer, "yes"); // a member with a badge can vote

      await revoke(realm, badgeMint, other.user.publicKey);
      await expectErrorCode(castVote(realm, 0, other, "yes"), "NotAMember");
      await withdraw(realm, other, 3_000); // the deposit is never trapped
      const voter = await program.account.voter.fetch(voterPda(realm, other.user.publicKey));
      expect(voter.deposited.toNumber()).to.equal(0);
    });
  });


  // ---- plan section 10 (#28): close_proposal and close_vote_record ----
  describe("close instructions", () => {
    const closeProposal = (realm: anchor.web3.PublicKey, id: number, proposer: User, signer: User = proposer) =>
      program.methods
        .closeProposal()
        .accountsPartial({ proposer: signer.user.publicKey, proposal: proposalPda(realm, id) })
        .signers([signer.user])
        .rpc();

    const closeVoteRecord = (realm: anchor.web3.PublicKey, id: number, owner: User, signer: User = owner) => {
      const proposal = proposalPda(realm, id);
      return program.methods
        .closeVoteRecord()
        .accountsPartial({
          owner: signer.user.publicKey,
          voteRecord: voteRecordPda(proposal, owner.user.publicKey),
          proposal,
        })
        .signers([signer.user])
        .rpc();
    };

    it("#28 rejects closing a Draft and an Active proposal (ProposalNotTerminal)", async () => {
      const realm = await newRealm("k1");
      const a = await newMember(realm, 2_000);
      await createProposal(realm, a, 0);
      await expectErrorCode(closeProposal(realm, 0, a), "ProposalNotTerminal");
      await activateProposal(realm, a, 0);
      await expectErrorCode(closeProposal(realm, 0, a), "ProposalNotTerminal");
    });

    it("closes a cancelled proposal, returns the rent, and a second close fails", async () => {
      const realm = await newRealm("k2");
      const a = await newMember(realm, 2_000);
      await createProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, a.user);
      const before = await provider.connection.getBalance(a.user.publicKey, "confirmed");
      await closeProposal(realm, 0, a);
      const after = await provider.connection.getBalance(a.user.publicKey, "confirmed");
      expect(after).to.be.greaterThan(before);
      expect(await program.account.proposal.fetchNullable(proposalPda(realm, 0))).to.equal(null);
      await expectErrorCode(closeProposal(realm, 0, a), "AccountNotInitialized");
    });

    it("rejects a stranger closing a proposal (Unauthorized)", async () => {
      const realm = await newRealm("k3");
      const a = await newMember(realm, 2_000);
      await createProposal(realm, a, 0);
      await cancelProposal(realm, 0, a, a.user);
      const stranger = await newUser(0);
      await expectErrorCode(closeProposal(realm, 0, a, stranger), "Unauthorized");
    });

    it("closes vote records only once the proposal is terminal, also after the proposal itself was closed", async () => {
      const realm = await shortRealm("k4");
      const a = await newMember(realm, 6_000);
      const b = await newMember(realm, 2_000);
      await newMember(realm, 2_000);
      await openAndVote(realm, a, 0, [[a, "yes"], [b, "no"]]);

      // Still Active (not finalized yet): the record cannot be closed, and a stranger cannot try.
      await expectErrorCode(closeVoteRecord(realm, 0, b), "ProposalNotTerminal");
      const stranger = await newUser(0);
      await expectErrorCode(closeVoteRecord(realm, 0, b, stranger), "Unauthorized");

      await waitForEnd(realm, 0);
      await finalizeProposal(realm, 0, a, a.user);

      // Proposal exists and is terminal: b closes its record.
      await closeVoteRecord(realm, 0, b);
      const bRecord = voteRecordPda(proposalPda(realm, 0), b.user.publicKey);
      expect(await program.account.voteRecord.fetchNullable(bRecord)).to.equal(null);

      // Proposal closed first: a can still close its own record afterwards.
      await closeProposal(realm, 0, a);
      await closeVoteRecord(realm, 0, a);
      const aRecord = voteRecordPda(proposalPda(realm, 0), a.user.publicKey);
      expect(await program.account.voteRecord.fetchNullable(aRecord)).to.equal(null);
    });
  });

});

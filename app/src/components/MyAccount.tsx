import { useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useProgram } from "../lib/program";
import { vaultPda, voterPda } from "../lib/pdas";
import { explainError } from "../lib/errors";
import { withRetry } from "../lib/retry";
import { toRaw, tokens, when } from "../lib/format";
import type { RealmData } from "../lib/types";

type Props = { realmKey: PublicKey; realm: RealmData; decimals: number; onChanged: () => void };

export function MyAccount({ realmKey, realm, decimals, onChanged }: Props) {
  const program = useProgram();
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [voter, setVoter] = useState<Awaited<ReturnType<typeof program.account.voter.fetchNullable>>>(null);
  const [wallet, setWallet] = useState("0");
  const [hasBadge, setHasBadge] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const gated = !realm.membershipMint.equals(PublicKey.default);

  const refresh = useCallback(async () => {
    if (!publicKey) return;
    setVoter(await program.account.voter.fetchNullable(voterPda(realmKey, publicKey)));
    const govAta = getAssociatedTokenAddressSync(realm.governanceMint, publicKey, false, realm.governanceTokenProgram);
    connection
      .getTokenAccountBalance(govAta, "confirmed")
      .then((b) => setWallet(b.value.amount))
      .catch(() => setWallet("0"));
    if (gated) {
      const badgeAta = getAssociatedTokenAddressSync(realm.membershipMint, publicKey, false, TOKEN_2022_PROGRAM_ID);
      connection
        .getTokenAccountBalance(badgeAta, "confirmed")
        .then((b) => setHasBadge(b.value.amount !== "0"))
        .catch(() => setHasBadge(false));
    }
  }, [program, connection, publicKey, realmKey, realm, gated]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!publicKey) return <section className="card"><h2>My account</h2><p className="hint">Connect your wallet to deposit and vote.</p></section>;

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(`${label}... confirm in your wallet`);
    try {
      const sig = await withRetry(fn);
      setMsg(`${label}: done (${sig.slice(0, 8)}...)`);
      setAmount("");
      await refresh();
      onChanged();
    } catch (e) {
      setMsg(explainError(e));
    } finally {
      setBusy(false);
    }
  };

  const voterKey = voterPda(realmKey, publicKey);
  const common = {
    owner: publicKey,
    realm: realmKey,
    voter: voterKey,
    governanceMint: realm.governanceMint,
    vault: vaultPda(realmKey),
    ownerTokenAccount: getAssociatedTokenAddressSync(realm.governanceMint, publicKey, false, realm.governanceTokenProgram),
    tokenProgram: realm.governanceTokenProgram,
  };
  const raw = toRaw(amount, decimals);

  const createVoter = () =>
    run("Create voter account", () =>
      program.methods
        .createVoter()
        .accountsPartial({
          owner: publicKey,
          realm: realmKey,
          voter: voterKey,
          memberBadge: gated
            ? getAssociatedTokenAddressSync(realm.membershipMint, publicKey, false, TOKEN_2022_PROGRAM_ID)
            : null,
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
    );
  const deposit = () => raw && run("Deposit", () => program.methods.deposit(raw).accountsPartial(common).rpc());
  const withdraw = () => raw && run("Withdraw", () => program.methods.withdraw(raw).accountsPartial(common).rpc());

  return (
    <section className="card">
      <h2>My account</h2>
      <dl>
        <div><dt>In your wallet</dt><dd>{tokens(BigInt(wallet), decimals)} tokens</dd></div>
        <div><dt>Deposited</dt><dd>{voter ? tokens(voter.deposited, decimals) : "-"} tokens</dd></div>
        <div><dt>Locked until</dt><dd>{voter ? when(voter.lockUntil.toNumber()) : "-"}</dd></div>
        <div><dt>Active proposals</dt><dd>{voter ? voter.activeProposals : "-"}</dd></div>
        {gated && <div><dt>Membership badge</dt><dd>{hasBadge ? "yes" : "no"}</dd></div>}
      </dl>

      {!voter ? (
        <div className="row" style={{ marginTop: 14 }}>
          <button onClick={createVoter} disabled={busy || (gated && !hasBadge)}>Create voter account</button>
          {gated && !hasBadge && <span className="hint">This realm needs a membership badge from its authority.</span>}
        </div>
      ) : (
        <div className="row" style={{ marginTop: 14 }}>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount of tokens" inputMode="decimal" />
          <button onClick={deposit} disabled={busy || !raw || raw.isZero()}>Deposit</button>
          <button className="ghost" onClick={withdraw} disabled={busy || !raw || raw.isZero()}>Withdraw</button>
        </div>
      )}
      {msg && <p className="hint">{msg}</p>}
    </section>
  );
}

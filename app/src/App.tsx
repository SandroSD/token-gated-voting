import { useCallback, useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { getMint } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { useProgram } from "./lib/program";
import { proposalPda } from "./lib/pdas";
import { explainError } from "./lib/errors";
import { DEFAULT_REALM, RPC_URL } from "./config";
import { ProposalList } from "./components/ProposalList";
import { MyAccount } from "./components/MyAccount";
import { CreateProposal } from "./components/CreateProposal";
import type { RealmData, ProposalData } from "./lib/types";

const STORAGE_KEY = "tgv.realm";
const saved = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

export default function App() {
  const program = useProgram();
  const { connection } = useConnection();
  const [input, setInput] = useState(saved() || DEFAULT_REALM);
  const [realmKey, setRealmKey] = useState<PublicKey | null>(null);
  const [realm, setRealm] = useState<RealmData | null>(null);
  const [decimals, setDecimals] = useState(0);
  const [proposals, setProposals] = useState<ProposalData[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (key: PublicKey) => {
      setLoading(true);
      setStatus("");
      try {
        const r = await program.account.realm.fetch(key);
        const mint = await getMint(connection, r.governanceMint, "confirmed", r.governanceTokenProgram);
        // Proposal ids are assumed to be 0..proposal_count-1 (verify against create_proposal).
        const count = r.proposalCount.toNumber();
        const keys = Array.from({ length: count }, (_, i) => proposalPda(key, i));
        const fetched = keys.length ? await program.account.proposal.fetchMultiple(keys) : [];
        const list: ProposalData[] = [];
        fetched.forEach((p, i) => p && list.push({ key: keys[i], ...p }));
        setRealm(r);
        setDecimals(mint.decimals);
        setProposals(list.reverse());
      } catch (e) {
        setRealm(null);
        setProposals([]);
        setStatus(explainError(e));
      } finally {
        setLoading(false);
      }
    },
    [program, connection],
  );

  useEffect(() => {
    if (realmKey) void load(realmKey);
  }, [realmKey, load]);

  const open = () => {
    try {
      const key = new PublicKey(input.trim());
      try {
        localStorage.setItem(STORAGE_KEY, key.toBase58());
      } catch {
        /* storage is only a convenience */
      }
      setRealmKey(key);
    } catch {
      setStatus("That is not a valid realm address.");
    }
  };

  return (
    <div className="shell">
      <header>
        <h1>Token-Gated Voting</h1>
        <WalletMultiButton />
      </header>

      <section className="card">
        <label htmlFor="realm">Realm address (devnet)</label>
        <div className="row">
          <input id="realm" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste a realm address" />
          <button onClick={open} disabled={!input.trim() || loading}>
            {loading ? "Loading..." : "Open"}
          </button>
          {realmKey && (
            <button className="ghost" onClick={() => load(realmKey)} disabled={loading}>
              Refresh
            </button>
          )}
        </div>
        {status && <p className="error">{status}</p>}
        {RPC_URL.includes("api.devnet.solana.com") && (
          <p className="hint">Using the public devnet RPC, which rate-limits. Set VITE_RPC_URL in .env.local for a dedicated endpoint.</p>
        )}
      </section>

      {realm && (
        <>
          <section className="card realm">
            <h2>{realm.name}</h2>
            <dl>
              <div><dt>Gate</dt><dd>{realm.membershipMint.equals(PublicKey.default) ? "open to token holders" : "membership badge required"}</dd></div>
              <div><dt>Quorum</dt><dd>{realm.quorumBps / 100}%</dd></div>
              <div><dt>Pass threshold</dt><dd>{realm.passThresholdBps / 100}%</dd></div>
              <div><dt>Proposals</dt><dd>{realm.proposalCount.toString()}</dd></div>
            </dl>
          </section>
          {realmKey && <MyAccount realmKey={realmKey} realm={realm} decimals={decimals} onChanged={() => load(realmKey)} />}
          {realmKey && <CreateProposal realmKey={realmKey} realm={realm} onChanged={() => load(realmKey)} />}
          {realmKey && (
            <ProposalList realmKey={realmKey} realm={realm} proposals={proposals} decimals={decimals} onChanged={() => load(realmKey)} />
          )}
        </>
      )}
    </div>
  );
}

import { useState } from "react";
import { BN } from "@anchor-lang/core";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useProgram } from "../lib/program";
import { proposalPda, voterPda } from "../lib/pdas";
import { useRunner } from "../lib/useRunner";
import type { RealmData } from "../lib/types";

// Program limits (programs/.../constants.rs): title 1..64 bytes, uri up to 128 bytes.
const MAX_TITLE = 64;
const MAX_URI = 128;
const utf8 = (s: string) => new TextEncoder().encode(s).length;

async function sha256(text: string): Promise<number[]> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest));
}

type Props = { realmKey: PublicKey; realm: RealmData; onChanged: () => void };

export function CreateProposal({ realmKey, realm, onChanged }: Props) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const { busy, msg, run } = useRunner(onChanged);
  const minMin = Math.ceil(realm.minVotingSecs.toNumber() / 60);
  const maxMin = Math.floor(realm.maxVotingSecs.toNumber() / 60);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [uri, setUri] = useState("");
  const [minutes, setMinutes] = useState(String(minMin));
  const [mode, setMode] = useState<"linear" | "quadratic">("quadratic");

  if (!publicKey) return null;

  const mins = Number(minutes);
  const problem =
    !title.trim() ? "Add a title."
    : utf8(title) > MAX_TITLE ? `Title is too long (max ${MAX_TITLE} bytes).`
    : utf8(uri) > MAX_URI ? `Link is too long (max ${MAX_URI} bytes).`
    : !Number.isInteger(mins) || mins < minMin || mins > maxMin ? `Voting time must be ${minMin} to ${maxMin} minutes.`
    : "";

  const create = async () => {
    const hash = await sha256(details);
    const ok = await run("Create proposal", () =>
      program.methods
        .createProposal(title.trim(), uri.trim(), hash, new BN(mins * 60), mode === "linear" ? { linear: {} } : { quadratic: {} })
        .accountsPartial({
          proposer: publicKey,
          realm: realmKey,
          voter: voterPda(realmKey, publicKey),
          proposal: proposalPda(realmKey, realm.proposalCount),
          systemProgram: SystemProgram.programId,
        })
        .rpc(),
    );
    if (ok) {
      setTitle("");
      setDetails("");
      setUri("");
    }
  };

  return (
    <section className="card">
      <h2>New proposal</h2>
      <label htmlFor="title">Title</label>
      <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="details" style={{ marginTop: 10 }}>Details (only its SHA-256 hash is stored on-chain)</label>
      <input id="details" value={details} onChange={(e) => setDetails(e.target.value)} />
      <label htmlFor="uri" style={{ marginTop: 10 }}>Link to the full text (optional)</label>
      <input id="uri" value={uri} onChange={(e) => setUri(e.target.value)} placeholder="https://..." />
      <div className="row" style={{ marginTop: 10, alignItems: "end" }}>
        <div>
          <label htmlFor="mins">Voting time (minutes, {minMin} to {maxMin})</label>
          <input id="mins" value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" />
        </div>
        <div>
          <label htmlFor="mode">Weighting</label>
          <select id="mode" value={mode} onChange={(e) => setMode(e.target.value as "linear" | "quadratic")}>
            <option value="quadratic">Quadratic (square root of deposit)</option>
            <option value="linear">Linear (1 token = 1 vote)</option>
          </select>
        </div>
        <button onClick={create} disabled={busy || !!problem}>Create</button>
      </div>
      {problem && title && <p className="error">{problem}</p>}
      {msg && <p className="hint">{msg}</p>}
      <p className="hint">New proposals start as Draft. Deposit tokens first, then activate it to open voting.</p>
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { useProgram } from "../lib/program";
import { voteRecordPda, voterPda } from "../lib/pdas";
import { useRunner } from "../lib/useRunner";
import { countdown, pct, tokens, variant } from "../lib/format";
import type { ProposalData, RealmData, VoteRecordData } from "../lib/types";

function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

type Choice = "yes" | "no" | "abstain";
type Props = { realmKey: PublicKey; realm: RealmData; proposals: ProposalData[]; decimals: number; onChanged: () => void };

export function ProposalList({ realmKey, realm, proposals, decimals, onChanged }: Props) {
  const program = useProgram();
  const { publicKey } = useWallet();
  const now = useNow();
  const [records, setRecords] = useState<Record<string, VoteRecordData | null>>({});

  const loadRecords = useCallback(async () => {
    if (!publicKey || !proposals.length) return setRecords({});
    const keys = proposals.map((p) => voteRecordPda(p.key, publicKey));
    const found = await program.account.voteRecord.fetchMultiple(keys);
    setRecords(Object.fromEntries(proposals.map((p, i) => [p.key.toBase58(), found[i]])));
  }, [program, publicKey, proposals]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const { busy, msg, run } = useRunner(async () => {
    onChanged();
  });

  const gated = !realm.membershipMint.equals(PublicKey.default);

  const vote = (p: ProposalData, choice: Choice) =>
    run(`Vote ${choice}`, () =>
      program.methods
        .castVote(choice === "yes" ? { yes: {} } : choice === "no" ? { no: {} } : { abstain: {} })
        .accountsPartial({
          signer: publicKey!,
          realm: realmKey,
          voter: voterPda(realmKey, publicKey!),
          proposal: p.key,
          voteRecord: voteRecordPda(p.key, publicKey!),
          memberBadge: gated
            ? getAssociatedTokenAddressSync(realm.membershipMint, publicKey!, false, TOKEN_2022_PROGRAM_ID)
            : null,
        })
        .rpc(),
    );
  const activate = (p: ProposalData) =>
    run("Activate", () =>
      program.methods.activateProposal().accountsPartial({ proposer: publicKey!, realm: realmKey, proposal: p.key }).rpc(),
    );
  const cancel = (p: ProposalData) =>
    run("Cancel", () =>
      program.methods
        .cancelProposal()
        .accountsPartial({ signer: publicKey!, realm: realmKey, proposal: p.key, proposerVoter: voterPda(realmKey, p.proposer) })
        .rpc(),
    );
  const finalize = (p: ProposalData) =>
    run("Finalize", () =>
      program.methods
        .finalizeProposal()
        .accountsPartial({ caller: publicKey!, realm: realmKey, proposal: p.key, proposerVoter: voterPda(realmKey, p.proposer) })
        .rpc(),
    );
  const closeProposal = (p: ProposalData) =>
    run("Close proposal", () => program.methods.closeProposal().accountsPartial({ proposer: publicKey!, proposal: p.key }).rpc());
  const closeRecord = (p: ProposalData) =>
    run("Close vote record", () =>
      program.methods
        .closeVoteRecord()
        .accountsPartial({ owner: publicKey!, voteRecord: voteRecordPda(p.key, publicKey!), proposal: p.key })
        .rpc(),
    );

  if (!proposals.length) return <p className="hint">No proposals in this realm yet.</p>;

  return (
    <section className="list">
      {msg && <p className="hint">{msg}</p>}
      {proposals.map((p) => {
        const state = variant(p.state);
        const total = p.yesWeight.add(p.noWeight).add(p.abstainWeight);
        const quorumNeeded = p.quorumBase.muln(p.quorumBps).divn(10_000);
        const quorumPct = pct(p.participatingRaw, quorumNeeded);
        const ends = p.votingEndsAt.toNumber();
        const mine = publicKey && p.proposer.equals(publicKey);
        const record = records[p.key.toBase58()];
        const terminal = state === "succeeded" || state === "defeated" || state === "cancelled";
        const open = state === "active" && now < ends;
        return (
          <article key={p.key.toBase58()} className="card proposal">
            <div className="top">
              <h3>#{p.id.toString()} {p.title}</h3>
              <span className={`badge ${state}`}>{state}</span>
            </div>
            <p className="meta">
              {variant(p.weightMode)} weighting
              {state === "active" && ` · ${countdown(ends - now)}`}
              {" · "}{p.voteCount} vote{p.voteCount === 1 ? "" : "s"}
              {record && ` · you voted ${variant(record.choice)}`}
            </p>
            <div className="bar" title="yes / no / abstain">
              <span className="yes" style={{ width: `${pct(p.yesWeight, total)}%` }} />
              <span className="no" style={{ width: `${pct(p.noWeight, total)}%` }} />
              <span className="abstain" style={{ width: `${pct(p.abstainWeight, total)}%` }} />
            </div>
            <p className="meta">
              Quorum {Math.min(quorumPct, 100).toFixed(0)}% reached ({tokens(p.participatingRaw, decimals)} of{" "}
              {tokens(quorumNeeded, decimals)} tokens needed)
            </p>
            {publicKey && (
              <div className="row actions">
                {state === "draft" && mine && (
                  <>
                    <button disabled={busy} onClick={() => activate(p)}>Activate</button>
                    <button className="ghost" disabled={busy} onClick={() => cancel(p)}>Cancel</button>
                  </>
                )}
                {open && !record && (
                  <>
                    <button disabled={busy} onClick={() => vote(p, "yes")}>Yes</button>
                    <button disabled={busy} onClick={() => vote(p, "no")}>No</button>
                    <button className="ghost" disabled={busy} onClick={() => vote(p, "abstain")}>Abstain</button>
                  </>
                )}
                {open && mine && (
                  <button className="ghost" disabled={busy} onClick={() => cancel(p)}>Cancel</button>
                )}
                {state === "active" && now >= ends && (
                  <button disabled={busy} onClick={() => finalize(p)}>Finalize</button>
                )}
                {terminal && record && (
                  <button className="ghost" disabled={busy} onClick={() => closeRecord(p)}>Close my vote record</button>
                )}
                {terminal && mine && (
                  <button className="ghost" disabled={busy} onClick={() => closeProposal(p)}>Close proposal</button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

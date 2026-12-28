import { useEffect, useState } from "react";
import { pct, tokens, variant, countdown } from "../lib/format";
import type { ProposalData } from "../lib/types";

function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function ProposalList({ proposals, decimals }: { proposals: ProposalData[]; decimals: number }) {
  const now = useNow();
  if (!proposals.length) return <p className="hint">No proposals in this realm yet.</p>;
  return (
    <section className="list">
      {proposals.map((p) => {
        const state = variant(p.state);
        const total = p.yesWeight.add(p.noWeight).add(p.abstainWeight);
        const quorumNeeded = p.quorumBase.muln(p.quorumBps).divn(10_000);
        const quorumPct = pct(p.participatingRaw, quorumNeeded);
        const ends = p.votingEndsAt.toNumber();
        return (
          <article key={p.key.toBase58()} className="card proposal">
            <div className="top">
              <h3>
                #{p.id.toString()} {p.title}
              </h3>
              <span className={`badge ${state}`}>{state}</span>
            </div>
            <p className="meta">
              {variant(p.weightMode)} weighting
              {state === "active" && ` · ${countdown(ends - now)}`}
              {" · "}
              {p.voteCount} vote{p.voteCount === 1 ? "" : "s"}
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
          </article>
        );
      })}
    </section>
  );
}

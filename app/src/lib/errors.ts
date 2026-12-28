import idl from "../idl/token_gated_voting.json";

const byCode = new Map<number, string>(idl.errors.map((e) => [e.code, e.msg ?? e.name]));

/** Turns a failed transaction into a message a person can act on. */
export function explainError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/already in use/i.test(text)) return "You already voted on this proposal.";
  if (/User rejected/i.test(text)) return "You rejected the request in your wallet.";
  const m = text.match(/custom program error: (0x[0-9a-f]+)/i) ?? text.match(/"Custom":\s*(\d+)/);
  if (m) {
    const code = m[1].startsWith("0x") ? parseInt(m[1], 16) : Number(m[1]);
    const known = byCode.get(code);
    if (known) return known;
  }
  return text;
}

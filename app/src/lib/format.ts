import { BN } from "@anchor-lang/core";

/** Anchor enums decode as `{ active: {} }`: return the variant name. */
export const variant = (e: object): string => Object.keys(e)[0];

/** Raw token units to a readable amount. Display only. */
export function tokens(raw: BN | bigint | number, decimals: number): string {
  const s = raw.toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals);
  const frac = s.slice(s.length - decimals).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

/** Ratio of two big numbers as a 0..100 percentage. Display only (never used for program rules). */
export function pct(part: BN, total: BN): number {
  if (total.isZero()) return 0;
  return Number(part.muln(10_000).div(total).toString()) / 100;
}

export function countdown(secsLeft: number): string {
  if (secsLeft <= 0) return "ended";
  const d = Math.floor(secsLeft / 86400);
  const h = Math.floor((secsLeft % 86400) / 3600);
  const m = Math.floor((secsLeft % 3600) / 60);
  const s = secsLeft % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}

/** "12.5" with 6 decimals -> 12_500_000 (raw units). Returns null when the text is not a valid amount. */
export function toRaw(text: string, decimals: number): BN | null {
  const t = text.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  if (frac.length > decimals) return null;
  return new BN(whole + frac.padEnd(decimals, "0"));
}

export const when = (unix: number): string => (unix > 0 ? new Date(unix * 1000).toLocaleString() : "-");

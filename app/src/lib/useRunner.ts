import { useState } from "react";
import { explainError } from "./errors";
import { withRetry } from "./retry";

/** Runs one transaction at a time and keeps a visible status line. */
export function useRunner(onDone: () => void | Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (label: string, fn: () => Promise<string>): Promise<boolean> => {
    setBusy(true);
    setMsg(`${label}... confirm in your wallet`);
    try {
      const sig = await withRetry(fn);
      setMsg(`${label}: done (${sig.slice(0, 8)}...)`);
      await onDone();
      return true;
    } catch (e) {
      setMsg(`${label} failed: ${explainError(e)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, run };
}

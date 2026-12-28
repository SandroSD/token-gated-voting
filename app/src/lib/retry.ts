const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The public devnet RPC is spread over several nodes, and one of them may not know the blockhash we just got.
 * That fails during simulation, before anything is sent, so retrying is safe. Any other error is not retried.
 */
export async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      if (i >= tries || !/blockhash not found/i.test(text)) throw e;
      await wait(1500);
    }
  }
}

---
paths:
  - "app/**"
---

# Frontend rules

- React + TypeScript + `@solana/wallet-adapter`. web3.js v1 only; do not mix web3.js v2.
- Copy the fresh IDL into `app/src/idl/` after every `anchor build` (stale IDL is a common bug).
- List proposals by deriving ids `0..proposal_count` and `getMultipleAccountsInfo`; fall back to a memcmp filter at offset 8.
- Map program errors from the IDL `errors` array to human text; map "already in use" on VoteRecord to "You already voted".
- Show every transaction status: building, signing, sending, confirming, done/failed with the signature.
- Pin wallet-adapter versions. Throttle polling; public devnet RPC is rate limited.
- Client validation mirrors the program limits (title 64, uri 128, durations).

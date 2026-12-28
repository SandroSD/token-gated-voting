// Must be the FIRST import of main.tsx: ES imports are evaluated in order, and web3.js / spl-token
// read the global `Buffer` while they load.
import { Buffer } from "buffer";

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;

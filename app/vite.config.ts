import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// web3.js v1 expects Node globals. `global` is mapped here; `Buffer` is set in src/polyfills.ts.
// Vite treats "buffer" as a Node built-in and externalizes it in the browser, so we point it at the npm package.
export default defineConfig({
  plugins: [react()],
  define: { global: "globalThis" },
  resolve: { alias: [{ find: /^buffer$/, replacement: "buffer/" }] },
});

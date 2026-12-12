import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  // The Cardano libraries under Mesh use Node globals (global, Buffer,
  // process) and modules (stream, events); without these the page throws on
  // load.
  plugins: [react(), nodePolyfills()],
  resolve: {
    // The page reuses the transaction builders in ../off-chain/src/equity.
    // Those files import Mesh too: resolve it to this package's copy, so the
    // page holds one Mesh, not two.
    dedupe: ["@meshsdk/core"],
  },
  server: {
    // Let the dev server read ../off-chain (the builders and the bundled blueprint).
    fs: { allow: [".."] },
  },
});

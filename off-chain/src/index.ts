// Library entry point: EquityLedger's off-chain code (script, data formats,
// transaction builders). Safe to import from a browser: no Node-only modules.
//
// Node-only helpers (reading .env, wallets from a mnemonic, waiting for
// transactions) live behind the "equityledger-off-chain/node" subpath.
export * from "./equity/index.js";

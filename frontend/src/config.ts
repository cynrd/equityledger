// Settings read from frontend/.env.local at build time (see .env.example).

import { addressFor } from "../../off-chain/src/equity/index";
import { walletToKeyHash } from "./units";

const NETWORK = "preprod";

const env = (name: string): string => (import.meta.env[name] ?? "").trim();

/** A setting that is not set yet. The UI shows a friendly empty state for it. */
export class MissingSetting extends Error {
  constructor(readonly setting: string) {
    super(`${setting} is not set: see frontend/README.md`);
  }
}

function required(name: string): string {
  const value = env(name);
  if (!value) throw new MissingSetting(name);
  return value;
}

// Demeter's Blockfrost-compatible API, authenticated by the key in the hostname
// (same scheme as `demeterUrl` in off-chain/src/node.ts).
export const demeterUrl = (): string =>
  `https://${required("VITE_DEMETER_API_KEY")}.cardano-${NETWORK}.blockfrost-m1.demeter.run/api/v0`;

/**
 * The company wallet's address (addr_test1...): the one setting that says
 * which company this page is for. Purchases are paid to it; the key and the
 * contract address follow from it.
 */
export const companyAddress = (): string => required("VITE_COMPANY_ADDRESS");

/** Payment key hash of the company's wallet (from its address); that wallet sees the company view. */
export function companyKeyHash(): string | null {
  try {
    return walletToKeyHash(companyAddress(), "VITE_COMPANY_ADDRESS");
  } catch (e) {
    console.warn("EquityLedger: no company key from VITE_COMPANY_ADDRESS", e);
    return null;
  }
}

/**
 * The company's contract address: the validator applied to the company's key
 * (same code as the transactions), so a new company needs no deployment step.
 */
export function grantsAddress(): string {
  const key = companyKeyHash();
  if (!key) throw new MissingSetting("VITE_COMPANY_ADDRESS");
  return addressFor(key, 0);
}

/** The company's name as shown in sentences ("Your options at Acme"). */
export const companyName = (): string => env("VITE_COMPANY_NAME") || "the company";

/**
 * The company's policy: days an employee has to buy after leaving. Every new
 * grant gets this window (the contract stores it in each grant; see
 * docs/design.md). Default 90.
 */
export function exerciseWindowDays(): bigint {
  const value = env("VITE_EXERCISE_WINDOW_DAYS") || "90";
  if (!/^\d+$/.test(value) || BigInt(value) === 0n) throw new Error("VITE_EXERCISE_WINDOW_DAYS must be a whole number of days greater than 0");
  return BigInt(value);
}


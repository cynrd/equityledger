// Settings read from frontend/.env.local at build time (see .env.example).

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

/** The contract address. Only known after deployment. */
export const grantsAddress = (): string => required("VITE_GRANTS_ADDRESS");

/** Payment key hash of the company's wallet; that wallet sees the company view. */
export const companyKeyHash = (): string | null => env("VITE_COMPANY_KEY_HASH").toLowerCase() || null;

/** The company wallet's address (addr_test1...): where option purchases are paid. */
export const companyAddress = (): string => required("VITE_COMPANY_ADDRESS");

/** The company's name as shown in sentences ("Your options at Acme"). */
export const companyName = (): string => env("VITE_COMPANY_NAME") || "Acme";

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

/**
 * DEV ONLY: fake data and a fake wallet picker instead of the chain and Lace.
 * Set VITE_MOCK_DATA=1 in .env.local; ignored in production builds.
 */
export const mockData = (): boolean => import.meta.env.DEV && env("VITE_MOCK_DATA") === "1";

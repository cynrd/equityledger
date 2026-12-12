// DEV ONLY: fake wallets and fake chain data, used when VITE_MOCK_DATA=1 in a
// dev build (see config.ts `mockData`). Nothing here touches the chain.
// Dates are relative to page load, so every state looks the same any day.

import type { EmploymentBox, Grant, GrantWithRecord, Ledger } from "./types";
import { MS_PER_DAY } from "./units";

const day = MS_PER_DAY;
const ADA = 1_000_000n;
const now = BigInt(Date.now());

const key = (pair: string) => pair.repeat(28);
const seal = (pair: string) => pair.repeat(32);
const ref = (n: number) => ({ txHash: "0".repeat(63) + n, outputIndex: 0 });

export const MOCK_COMPANY_KEY = key("ac");

/** The wallets the dev picker can "connect". */
export const MOCK_WALLETS = {
  none: { label: "Not connected", keyHash: null },
  ana: { label: "Ana (left, can buy)", keyHash: key("a1") },
  bruno: { label: "Bruno (employed)", keyHash: key("b2") },
  carla: { label: "Carla (left, window closed)", keyHash: key("c3") },
  dana: { label: "Dana (no grants)", keyHash: key("d4") },
  company: { label: "Company", keyHash: MOCK_COMPANY_KEY },
  companyEmpty: { label: "Company, no grants yet", keyHash: MOCK_COMPANY_KEY },
} as const;

export type MockWallet = keyof typeof MOCK_WALLETS;

/** SHARE tokens each fake wallet holds. */
export const MOCK_SHARES: Partial<Record<MockWallet, bigint>> = { carla: 150n };

function record(n: number, pair: string, leftAt: bigint | null): EmploymentBox {
  return {
    ref: ref(n),
    seal: seal(`e${n}`),
    employment: { employee: { kind: "VerificationKey", hash: key(pair) }, left_at: leftAt },
  };
}

function grant(n: number, r: EmploymentBox, g: Omit<Grant, "employee" | "employment">): GrantWithRecord {
  return {
    box: { ref: ref(10 + n), seal: seal(`f${n}`), grant: { ...g, employee: r.employment.employee, employment: r.seal } },
    record: r,
  };
}

// Ana left 27 days ago with 2 of 10 steps vested; 63 days left to buy.
const anaLeft = now - 27n * day;
const ana = record(1, "a1", anaLeft);
// Bruno still works there: 5 of 12 steps vested, the next in 20 days.
const bruno = record(2, "b2", null);
// Carla left 200 days ago; her 90-day window is closed. She bought 150.
const carlaLeft = now - 200n * day;
const carla = record(3, "c3", carlaLeft);
// Eve has a record but no grant yet (shows up in the departure picker).
const eve = record(4, "e5", null);

const anaStart = anaLeft - 260n * day;
const brunoStart = now - 700n * day;
const carlaStart = carlaLeft - 400n * day;

export const MOCK_LEDGER: Ledger = {
  employments: [ana, bruno, carla, eve],
  grants: [
    grant(1, ana, {
      total_options: 1200n, exercise_price: 2n * ADA, vesting_start: anaStart, vesting_period: 120n * day,
      vesting_end: anaStart + 10n * 120n * day, exercised: 0n, exercise_window: 90n * day,
    }),
    grant(2, bruno, {
      total_options: 2400n, exercise_price: 1_500_000n, vesting_start: brunoStart, vesting_period: 120n * day,
      vesting_end: brunoStart + 12n * 120n * day, exercised: 0n, exercise_window: 90n * day,
    }),
    grant(3, carla, {
      total_options: 600n, exercise_price: 1n * ADA, vesting_start: carlaStart, vesting_period: 90n * day,
      vesting_end: carlaStart + 4n * 90n * day, exercised: 150n, exercise_window: 90n * day,
    }),
  ],
};

export const MOCK_EMPTY_LEDGER: Ledger = { employments: [], grants: [] };

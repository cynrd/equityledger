import { describe, expect, it } from "vitest";

import type { Grant } from "./types";
import { buyableNow, vested, vestingSteps } from "./vesting";

// Same numbers as the toy fixture used for v1 (start 0, step 100, end 1000).
const grant: Grant = {
  employee: { kind: "VerificationKey", hash: "aa" },
  employment: "ee",
  total_options: 1200n,
  exercise_price: 2_000_000n,
  vesting_start: 0n,
  vesting_period: 100n,
  vesting_end: 1000n,
  exercised: 0n,
  exercise_window: 500n,
};

describe("vested", () => {
  it("counts whole steps only", () => {
    expect(vested(grant, null, 99n)).toBe(0n);
    expect(vested(grant, null, 100n)).toBe(120n);
    expect(vested(grant, null, 150n)).toBe(120n);
    expect(vested(grant, null, 5000n)).toBe(1200n);
  });

  it("stops at the departure", () => {
    expect(vested(grant, 250n, 1000n)).toBe(240n);
    expect(vested(grant, 250n, 120n)).toBe(120n);
  });

  it("is 0 before the start", () => {
    expect(vested(grant, null, -50n)).toBe(0n);
  });
});

describe("vestingSteps", () => {
  it("lists each step with what it adds", () => {
    const steps = vestingSteps(grant);
    expect(steps).toHaveLength(10);
    expect(steps[0]).toEqual({ at: 100n, amount: 120n });
    expect(steps.at(-1)).toEqual({ at: 1000n, amount: 120n });
    expect(steps.reduce((s, x) => s + x.amount, 0n)).toBe(1200n);
  });

  it("floors uneven steps and still sums to the total", () => {
    const steps = vestingSteps({ ...grant, total_options: 1000n, vesting_end: 1200n });
    expect(steps).toHaveLength(12);
    expect(steps.reduce((s, x) => s + x.amount, 0n)).toBe(1000n);
    expect(new Set(steps.map((x) => x.amount))).toEqual(new Set([83n, 84n]));
  });
});

describe("buyableNow", () => {
  it("is 0 while employed", () => {
    expect(buyableNow(grant, null, 400n)).toBe(0n);
  });

  it("is what vested by the departure minus what was bought, inside the window", () => {
    expect(buyableNow(grant, 250n, 251n)).toBe(240n);
    expect(buyableNow({ ...grant, exercised: 40n }, 250n, 700n)).toBe(200n);
  });

  it("is 0 at the departure instant and once the window closes", () => {
    expect(buyableNow(grant, 250n, 250n)).toBe(0n);
    expect(buyableNow(grant, 250n, 750n)).toBe(0n);
  });
});

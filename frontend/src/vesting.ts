import { vested as vestedOffChain } from "../../off-chain/src/equity/index";
import type { Grant } from "./types";

/**
 * Options vested at `now` (POSIX ms), in whole steps. Vesting stops at
 * `leftAt`, the departure date from the employee's employment record. One
 * formula for the page and the transactions: the off-chain library's, which
 * mirrors `vested` in on-chain/lib/equityledger/vesting.ak.
 */
export function vested(grant: Grant, leftAt: bigint | null, now: bigint): bigint {
  return vestedOffChain(
    {
      employeeKeyHash: "",
      employmentSeal: grant.employment,
      totalOptions: grant.total_options,
      exercisePrice: grant.exercise_price,
      vestingStart: grant.vesting_start,
      vestingPeriod: grant.vesting_period,
      vestingEnd: grant.vesting_end,
      exerciseWindow: grant.exercise_window,
    },
    leftAt ?? undefined,
    now,
  );
}

/** One vesting step: at time `at`, `amount` more options vest. */
export type Step = { at: bigint; amount: bigint };

/** No real schedule has more steps; guards the page against absurd data. */
export const MAX_STEPS = 1200;

/**
 * Every step of the schedule, from the first to the one that reaches the
 * total (at most MAX_STEPS).
 */
export function vestingSteps(grant: Grant): Step[] {
  const steps: Step[] = [];
  let before = 0n;
  for (let at = grant.vesting_start + grant.vesting_period; steps.length < MAX_STEPS; at += grant.vesting_period) {
    const after = vested(grant, null, at);
    steps.push({ at, amount: after - before });
    before = after;
    if (at >= grant.vesting_end) break;
  }
  return steps;
}

/** The moment the exercise window closes. */
export const windowCloses = (grant: Grant, leftAt: bigint): bigint => leftAt + grant.exercise_window;

/**
 * Options the employee may buy at `now`. Like the validator: only after the
 * departure, strictly before the window closes, up to what vested by the
 * departure minus what was already bought.
 */
export function buyableNow(grant: Grant, leftAt: bigint | null, now: bigint): bigint {
  if (leftAt === null || now <= leftAt || now >= windowCloses(grant, leftAt)) return 0n;
  const left = vested(grant, leftAt, leftAt) - grant.exercised;
  return left > 0n ? left : 0n;
}

import type { Grant } from "./types";

// Mirrors `vested` in on-chain/lib/equityledger/vesting.ak and the library's
// `linear.vested_quantity`, so the page shows the number the validator checks.

// Aiken's `/` floors toward negative infinity; bigint `/` truncates toward zero.
const floorDiv = (a: bigint, b: bigint): bigint => {
  const q = a / b;
  return (a % b !== 0n && (a < 0n) !== (b < 0n)) ? q - 1n : q;
};

const vestedQuantity = (total: bigint, start: bigint, end: bigint, now: bigint): bigint => {
  if (now <= start) return 0n;
  if (now >= end) return total;
  return floorDiv(total * (now - start), end - start);
};

/**
 * Options vested at `now` (POSIX ms), in whole steps. Vesting stops at
 * `leftAt`, the departure date from the employee's employment record.
 */
export function vested(grant: Grant, leftAt: bigint | null, now: bigint): bigint {
  const until = leftAt === null || now < leftAt ? now : leftAt;
  const stepsDone = floorDiv(until - grant.vesting_start, grant.vesting_period);
  const lastStep = grant.vesting_start + stepsDone * grant.vesting_period;
  return vestedQuantity(grant.total_options, grant.vesting_start, grant.vesting_end, lastStep);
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

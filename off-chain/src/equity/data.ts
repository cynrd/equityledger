// How our data is written for the chain: datums, redeemers and seal names,
// mirroring on-chain/lib/equityledger/types.ak and seal.ak. On-chain, every
// value is a constructor (variant number + list of fields); fields have no
// names, only positions, so the order here must match types.ak exactly.

import { mConStr0, mConStr1, resolveDataHash } from "@meshsdk/core";

/** What the company decides when granting options (amounts in lovelace, times in ms). */
export type GrantTerms = {
  employeeKeyHash: string;
  /** Seal name of the employee's employment record. */
  employmentSeal: string;
  totalOptions: bigint;
  /** Lovelace per option. */
  exercisePrice: bigint;
  /** POSIX time in milliseconds. */
  vestingStart: bigint;
  /** Milliseconds per step. */
  vestingPeriod: bigint;
  vestingEnd: bigint;
  /** Milliseconds after leaving during which options can be bought. */
  exerciseWindow: bigint;
};

/** The seal's token name: hash of the seed box spent to create it (same as seal.ak). */
export function sealName(seedTxHash: string, seedIndex: number): string {
  return resolveDataHash(mConStr0([seedTxHash, seedIndex]));
}

/** The datum of a new employment record: this employee, still employed. */
export function newEmploymentDatum(employeeKeyHash: string) {
  return mConStr0([mConStr0([mConStr0([employeeKeyHash]), mConStr1([])])]);
}

/** The datum of a new grant: GrantDatum(Grant { ..., exercised: 0 }). */
export function newGrantDatum(t: GrantTerms) {
  return mConStr1([
    mConStr0([
      mConStr0([t.employeeKeyHash]),
      t.employmentSeal,
      t.totalOptions,
      t.exercisePrice,
      t.vestingStart,
      t.vestingPeriod,
      t.vestingEnd,
      0n,
      t.exerciseWindow,
    ]),
  ]);
}

/** Mint redeemer: "create an employment record from this seed". */
export function createEmploymentRedeemer(seedTxHash: string, seedIndex: number) {
  return mConStr0([mConStr0([seedTxHash, seedIndex])]);
}

/** Mint redeemer: "create a grant from this seed" (CreateGrant = variant 1). */
export function createGrantRedeemer(seedTxHash: string, seedIndex: number) {
  return mConStr1([mConStr0([seedTxHash, seedIndex])]);
}
/** The datum of a record after the departure: same employee, left_at = Some(leftAt). */
export function departedEmploymentDatum(employeeKeyHash: string, leftAt: bigint) {
  return mConStr0([mConStr0([mConStr0([employeeKeyHash]), mConStr0([leftAt])])]);
}

/** Spend redeemer: "record the departure at leftAt" (Depart = variant 0 of SpendAction). */
export function departRedeemer(leftAt: bigint) {
  return mConStr0([leftAt]);
}

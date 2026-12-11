// How our data is written for the chain: datums, redeemers and seal names,
// mirroring on-chain/lib/equityledger/types.ak and seal.ak. On-chain, every
// value is a constructor (variant number + list of fields); fields have no
// names, only positions, so the order here must match types.ak exactly.

import {
  deserializeDatum,
  mConStr0,
  mConStr1,
  mConStr2,
  resolveDataHash,
} from "@meshsdk/core";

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
export function createEmploymentRedeemer(
  seedTxHash: string,
  seedIndex: number,
) {
  return mConStr0([mConStr0([seedTxHash, seedIndex])]);
}

/** Mint redeemer: "create a grant from this seed" (CreateGrant = variant 1). */
export function createGrantRedeemer(seedTxHash: string, seedIndex: number) {
  return mConStr1([mConStr0([seedTxHash, seedIndex])]);
}
/** The datum of a record after the departure: same employee, left_at = Some(leftAt). */
export function departedEmploymentDatum(
  employeeKeyHash: string,
  leftAt: bigint,
) {
  return mConStr0([
    mConStr0([mConStr0([employeeKeyHash]), mConStr0([leftAt])]),
  ]);
}

/** Spend redeemer: "record the departure at leftAt" (Depart = variant 0 of SpendAction). */
export function departRedeemer(leftAt: bigint) {
  return mConStr0([leftAt]);
}

/** A grant as stored on-chain: its terms plus how many options were already bought. */
export type Grant = GrantTerms & { exercised: bigint };

/** The full grant datum: GrantDatum(Grant { ... }). Fields in the order of types.ak. */
export function grantDatum(g: Grant) {
  return mConStr1([
    mConStr0([
      mConStr0([g.employeeKeyHash]),
      g.employmentSeal,
      g.totalOptions,
      g.exercisePrice,
      g.vestingStart,
      g.vestingPeriod,
      g.vestingEnd,
      g.exercised,
      g.exerciseWindow,
    ]),
  ]);
}

/** Read a grant back from a box's inline datum (CBOR hex): the mirror of grantDatum. */
export function decodeGrant(datumCbor: string): Grant {
  const outer = deserializeDatum(datumCbor);
  if (outer.constructor !== 1n && outer.constructor !== 1)
    throw new Error("Not a grant datum");
  const f = outer.fields[0].fields;
  const int = (i: number) => BigInt(f[i].int);
  return {
    employeeKeyHash: f[0].fields[0].bytes,
    employmentSeal: f[1].bytes,
    totalOptions: int(2),
    exercisePrice: int(3),
    vestingStart: int(4),
    vestingPeriod: int(5),
    vestingEnd: int(6),
    exercised: int(7),
    exerciseWindow: int(8),
  };
}

/** Read an employment record's departure date (None -> undefined). */
export function decodeLeftAt(datumCbor: string): bigint | undefined {
  const outer = deserializeDatum(datumCbor);
  if (outer.constructor !== 0n && outer.constructor !== 0)
    throw new Error("Not an employment record");
  const leftAt = outer.fields[0].fields[1];
  return leftAt.constructor === 0n || leftAt.constructor === 0
    ? BigInt(leftAt.fields[0].int)
    : undefined;
}

/** Spend redeemer: "buy `quantity` options" (Exercise = variant 1 of SpendAction). */
export function exerciseRedeemer(quantity: bigint) {
  return mConStr1([quantity]);
}

/** Mint redeemer: "mint the shares of this exercise" (MintShares = variant 2 of MintAction). */
export function mintSharesRedeemer() {
  return mConStr2([]);
}

/** Token name of the shares ("SHARE" in hex), as in types.ak. */
export const SHARE_NAME = "5348415245";

/** Vested options at `now`, in whole steps, frozen at `leftAt` (mirrors vesting.ak). */
export function vested(
  g: GrantTerms,
  leftAt: bigint | undefined,
  now: bigint,
): bigint {
  const until = leftAt !== undefined && leftAt < now ? leftAt : now;
  if (until < g.vestingStart) return 0n;
  const steps = (until - g.vestingStart) / g.vestingPeriod;
  const lastStep = g.vestingStart + steps * g.vestingPeriod;
  if (lastStep >= g.vestingEnd) return g.totalOptions;
  return (
    (g.totalOptions * (lastStep - g.vestingStart)) /
    (g.vestingEnd - g.vestingStart)
  );
}

// Reading what sits at the contract address: datum decoding and seal checks.
// No network here, so it can be unit-tested.

import { deserializeDatum, type UTxO } from "@meshsdk/core";

import type {
  Credential,
  EmploymentBox,
  EquityDatum,
  GrantBox,
  GrantWithRecord,
  Ledger,
} from "./types";

/** Token name of the shares minted on exercise: "SHARE" in hex. */
import { SHARE_NAME } from "../../off-chain/src/equity/index";

export const SHARE_NAME_HEX = SHARE_NAME;

// --- Datum decoding -------------------------------------------------------
// deserializeDatum gives Plutus data as JSON: { constructor, fields } for a
// constructor, { int } for an integer, { bytes } for a byte string.

type PlutusJson = { constructor?: bigint | number; fields?: PlutusJson[]; int?: bigint | number; bytes?: string };

class ShapeError extends Error {}

function constr(d: PlutusJson, arity: number): { index: number; fields: PlutusJson[] } {
  // hasOwn: every JS object inherits a `constructor` property.
  if (!Object.hasOwn(d, "constructor") || d.fields?.length !== arity) throw new ShapeError();
  return { index: Number(d.constructor), fields: d.fields };
}

function int(d: PlutusJson): bigint {
  if (d.int === undefined) throw new ShapeError();
  return BigInt(d.int);
}

function bytes(d: PlutusJson): string {
  if (d.bytes === undefined) throw new ShapeError();
  return d.bytes.toLowerCase();
}

function credential(d: PlutusJson): Credential {
  const { index, fields } = constr(d, 1);
  if (index === 0) return { kind: "VerificationKey", hash: bytes(fields[0]) };
  if (index === 1) return { kind: "Script", hash: bytes(fields[0]) };
  throw new ShapeError();
}

/** Aiken `Option<Int>`: Some is constructor 0 with one field, None is 1 with none. */
function optionInt(d: PlutusJson): bigint | null {
  const isNone = Number(d.constructor) === 1;
  const { index, fields } = constr(d, isNone ? 0 : 1);
  if (isNone) return null;
  if (index !== 0) throw new ShapeError();
  return int(fields[0]);
}

/** The EquityDatum in a datum (CBOR hex), or null when the datum is something else. */
export function decodeEquityDatum(cbor: string): EquityDatum | null {
  try {
    const { index, fields: [inner] } = constr(deserializeDatum<PlutusJson>(cbor), 1);
    if (index === 0) {
      const { index: i, fields: f } = constr(inner, 2);
      if (i !== 0) return null;
      return { kind: "Employment", employment: { employee: credential(f[0]), left_at: optionInt(f[1]) } };
    }
    if (index === 1) {
      const { index: i, fields: f } = constr(inner, 9);
      if (i !== 0) return null;
      return {
        kind: "Grant",
        grant: {
          employee: credential(f[0]),
          employment: bytes(f[1]),
          total_options: int(f[2]),
          exercise_price: int(f[3]),
          vesting_start: int(f[4]),
          vesting_period: int(f[5]),
          vesting_end: int(f[6]),
          exercised: int(f[7]),
          exercise_window: int(f[8]),
        },
      };
    }
    return null;
  } catch {
    // Wrong shape (ShapeError) or not decodable at all: not one of ours.
    return null;
  }
}

// --- Seals ----------------------------------------------------------------

/**
 * The seal name (hex) of a box, or null when it has none. Mirrors
 * `is_sealed` in on-chain/lib/equityledger/seal.ak: exactly one token of our
 * policy, quantity 1, and not SHARE (anyone holding a share could put one in
 * a fake box).
 */
export function sealOf(amount: UTxO["output"]["amount"], policyId: string): string | null {
  const ours = amount.filter((a) => a.unit !== "lovelace" && a.unit.startsWith(policyId));
  if (ours.length !== 1) return null;
  const [token] = ours;
  const name = token.unit.slice(policyId.length).toLowerCase();
  if (BigInt(token.quantity) !== 1n || name === SHARE_NAME_HEX) return null;
  return name;
}

const sameCredential = (a: Credential, b: Credential) => a.kind === b.kind && a.hash === b.hash;

/**
 * The genuine records and grants among the boxes at the contract address.
 * A grant counts only if the record it names (by exact seal name) is there
 * and belongs to the same employee.
 */
export function buildLedger(utxos: UTxO[], policyId: string): Ledger {
  const employments: EmploymentBox[] = [];
  const grantBoxes: GrantBox[] = [];

  for (const utxo of utxos) {
    const seal = sealOf(utxo.output.amount, policyId);
    if (!seal || !utxo.output.plutusData) continue;
    const datum = decodeEquityDatum(utxo.output.plutusData);
    if (!datum) continue;
    const ref = { txHash: utxo.input.txHash, outputIndex: utxo.input.outputIndex };
    if (datum.kind === "Employment") employments.push({ ref, seal, employment: datum.employment });
    else grantBoxes.push({ ref, seal, grant: datum.grant });
  }

  const recordBySeal = new Map(employments.map((r) => [r.seal, r]));
  const grants: GrantWithRecord[] = [];
  for (const box of grantBoxes) {
    const record = recordBySeal.get(box.grant.employment);
    if (!record || !sameCredential(record.employment.employee, box.grant.employee)) {
      console.warn("EquityLedger: grant without a matching employment record, skipped", box.ref);
      continue;
    }
    grants.push({ box, record });
  }
  return { employments, grants };
}

/** The payment key hash a credential stands for, or null for a script. */
export const keyHashOf = (c: Credential): string | null => (c.kind === "VerificationKey" ? c.hash : null);

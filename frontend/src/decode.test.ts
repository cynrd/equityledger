import { describe, expect, it } from "vitest";
import { serializeData, type UTxO } from "@meshsdk/core";

import { buildLedger, decodeEquityDatum, SHARE_NAME_HEX, sealOf } from "./decode";

// Plutus data in Mesh's JSON form, as Aiken encodes types.ak.
type D = { constructor: number; fields: D[] } | { int: number } | { bytes: string };
const con = (constructor: number, fields: D[] = []): D => ({ constructor, fields });
const int = (n: number): D => ({ int: n });
const bytes = (b: string): D => ({ bytes: b });
const cbor = (d: D) => serializeData(d, "JSON");

const POLICY = "11".repeat(28);
const ANA = "a1".repeat(28);
const RECORD_SEAL = "e1".repeat(32);
const GRANT_SEAL = "f1".repeat(32);

const vkey = (h: string) => con(0, [bytes(h)]);
const employmentDatum = (who: string, leftAt: number | null) =>
  cbor(con(0, [con(0, [vkey(who), leftAt === null ? con(1) : con(0, [int(leftAt)])])]));
const grantDatum = (who: string, record: string) =>
  cbor(con(1, [con(0, [vkey(who), bytes(record), int(1200), int(2_000_000), int(0), int(100), int(1000), int(0), int(500)])]));

function utxo(n: number, datum: string, tokens: [string, string][]): UTxO {
  return {
    input: { txHash: "0".repeat(63) + n, outputIndex: 0 },
    output: {
      address: "addr_test1",
      amount: [{ unit: "lovelace", quantity: "2000000" }, ...tokens.map(([unit, quantity]) => ({ unit, quantity }))],
      plutusData: datum,
    },
  };
}

describe("decodeEquityDatum", () => {
  it("reads an employment record", () => {
    expect(decodeEquityDatum(employmentDatum(ANA, null))).toEqual({
      kind: "Employment",
      employment: { employee: { kind: "VerificationKey", hash: ANA }, left_at: null },
    });
    expect(decodeEquityDatum(employmentDatum(ANA, 250))).toMatchObject({ employment: { left_at: 250n } });
  });

  it("reads a grant", () => {
    expect(decodeEquityDatum(grantDatum(ANA, RECORD_SEAL))).toEqual({
      kind: "Grant",
      grant: {
        employee: { kind: "VerificationKey", hash: ANA },
        employment: RECORD_SEAL,
        total_options: 1200n,
        exercise_price: 2_000_000n,
        vesting_start: 0n,
        vesting_period: 100n,
        vesting_end: 1000n,
        exercised: 0n,
        exercise_window: 500n,
      },
    });
  });

  it("returns null for other shapes", () => {
    expect(decodeEquityDatum(cbor(int(5)))).toBeNull();
    expect(decodeEquityDatum(cbor(con(2, [int(1)])))).toBeNull();
    expect(decodeEquityDatum("zz")).toBeNull();
  });
});

describe("sealOf", () => {
  const amount = (tokens: [string, string][]) => utxo(0, "", tokens).output.amount;

  it("accepts exactly one non-SHARE token with quantity 1", () => {
    expect(sealOf(amount([[POLICY + RECORD_SEAL, "1"]]), POLICY)).toBe(RECORD_SEAL);
  });

  it("rejects SHARE, quantity > 1, two tokens and no token", () => {
    expect(sealOf(amount([[POLICY + SHARE_NAME_HEX, "1"]]), POLICY)).toBeNull();
    expect(sealOf(amount([[POLICY + RECORD_SEAL, "2"]]), POLICY)).toBeNull();
    expect(sealOf(amount([[POLICY + RECORD_SEAL, "1"], [POLICY + SHARE_NAME_HEX, "5"]]), POLICY)).toBeNull();
    expect(sealOf(amount([]), POLICY)).toBeNull();
  });

  it("ignores other policies", () => {
    expect(sealOf(amount([["22".repeat(28) + "abcd", "1"], [POLICY + GRANT_SEAL, "1"]]), POLICY)).toBe(GRANT_SEAL);
  });
});

describe("buildLedger", () => {
  const record = utxo(1, employmentDatum(ANA, null), [[POLICY + RECORD_SEAL, "1"]]);
  const grant = utxo(2, grantDatum(ANA, RECORD_SEAL), [[POLICY + GRANT_SEAL, "1"]]);

  it("links a grant to the record it names", () => {
    const ledger = buildLedger([record, grant], POLICY);
    expect(ledger.employments).toHaveLength(1);
    expect(ledger.grants).toHaveLength(1);
    expect(ledger.grants[0].record.seal).toBe(RECORD_SEAL);
  });

  it("drops a fake box sealed with a SHARE token", () => {
    const fake = utxo(3, grantDatum(ANA, RECORD_SEAL), [[POLICY + SHARE_NAME_HEX, "1"]]);
    expect(buildLedger([record, fake], POLICY).grants).toHaveLength(0);
  });

  it("drops a grant whose record is missing or belongs to someone else", () => {
    expect(buildLedger([grant], POLICY).grants).toHaveLength(0);
    const other = utxo(4, employmentDatum("b2".repeat(28), null), [[POLICY + RECORD_SEAL, "1"]]);
    expect(buildLedger([other, grant], POLICY).grants).toHaveLength(0);
  });
});

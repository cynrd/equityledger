import { describe, expect, it } from "vitest";

import { purchasePayment } from "./transactions.js";

// Preprod's coinsPerUtxoSize since 2022 (lovelace per byte of an output)
const PER_BYTE = 4310;
const COMPANY =
  "addr_test1qp5hx270d50llxw9mc4f3fnln2f08ljzl6tttn3p3p90ennfk02t4uxmnurm8ze0wc4kqxwzl66m0zeeg76epv4fuhwqwmkj5r";
const GRANT = { txHash: "ab".repeat(32), outputIndex: 0 };
const ADA = 1_000_000n;

describe("purchasePayment", () => {
  it("pays the price when it covers the network's minimum", () => {
    expect(purchasePayment(2n, ADA, COMPANY, GRANT, PER_BYTE)).toBe(2n * ADA);
    expect(purchasePayment(100n, ADA, COMPANY, GRANT, PER_BYTE)).toBe(100n * ADA);
  });

  it("raises a small price to the minimum the payment output needs", () => {
    // the node asked for exactly this when 1 option at 1 ADA was refused
    expect(purchasePayment(1n, ADA, COMPANY, GRANT, PER_BYTE)).toBe(1_176_630n);
    expect(purchasePayment(1n, 0n, COMPANY, GRANT, PER_BYTE)).toBe(1_176_630n);
  });

  it("follows the network parameter", () => {
    expect(purchasePayment(1n, ADA, COMPANY, GRANT, 2 * PER_BYTE)).toBeGreaterThan(2n * ADA);
  });
});

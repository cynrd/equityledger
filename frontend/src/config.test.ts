import { afterEach, describe, expect, it, vi } from "vitest";

import { companyKeyHash, grantsAddress } from "./config";

const ACME = "addr_test1qp5hx270d50llxw9mc4f3fnln2f08ljzl6tttn3p3p90ennfk02t4uxmnurm8ze0wc4kqxwzl66m0zeeg76epv4fuhwqwmkj5r";

describe("the company follows from its address", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("gives Acme's key and the deployed contract address", () => {
    vi.stubEnv("VITE_COMPANY_ADDRESS", ACME);
    expect(companyKeyHash()).toBe("69732bcf6d1fff99c5de2a98a67f9a92f3fe42fe96b5ce21884afcce");
    expect(grantsAddress()).toBe("addr_test1wqjn3ml372gz2vf8zfdvfa86qrcsuxfftdes246l98z79ugylnpqu");
  });

  it("gives another company its own contract", () => {
    vi.stubEnv(
      "VITE_COMPANY_ADDRESS",
      "addr_test1qz958fsa46z6kg6rwys0w2xaz6zhtd4pgwfssa6sxxr8zy3u23udj7eyng9aj0yclq00z3v9w8fm4yzdjacjyyggs3aszndehn",
    );
    expect(companyKeyHash()).toBe("8b43a61dae85ab23437120f728dd168575b6a1439308775031867112");
    expect(grantsAddress()).not.toBe("addr_test1wqjn3ml372gz2vf8zfdvfa86qrcsuxfftdes246l98z79ugylnpqu");
    expect(grantsAddress()).toMatch(/^addr_test1w/);
  });

  it("knows no company without an address", () => {
    vi.stubEnv("VITE_COMPANY_ADDRESS", "");
    expect(companyKeyHash()).toBeNull();
    expect(() => grantsAddress()).toThrow();
  });
});

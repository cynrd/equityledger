import { describe, expect, it } from "vitest";

import { fileDirectory } from "./directory";

const ANA_ADDR =
  "addr_test1qz958fsa46z6kg6rwys0w2xaz6zhtd4pgwfssa6sxxr8zy3u23udj7eyng9aj0yclq00z3v9w8fm4yzdjacjyyggs3aszndehn";
const ANA_KEY = "8b43a61dae85ab23437120f728dd168575b6a1439308775031867112";

describe("fileDirectory", () => {
  it("finds a name by the key of an address", () => {
    expect(fileDirectory([{ name: "Ana", wallet: ANA_ADDR }]).nameOf(ANA_KEY)).toBe("Ana");
  });

  it("accepts a key hash, in any case", () => {
    expect(fileDirectory([{ name: "Ana", wallet: ANA_KEY.toUpperCase() }]).nameOf(ANA_KEY)).toBe("Ana");
  });

  it("knows nobody without a file, and skips bad lines", () => {
    expect(fileDirectory(undefined).nameOf(ANA_KEY)).toBeNull();
    expect(fileDirectory([{ name: "", wallet: ANA_ADDR }, { name: "X", wallet: "nope" }]).nameOf(ANA_KEY)).toBeNull();
  });
});

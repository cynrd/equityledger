import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import {
  MeshWallet,
  TxBuilder,
  YaciProvider,
  resolvePaymentKeyHash,
} from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { resolveNetwork, waitForTx } from "./node.js";
import {
  addressFor,
  createEmployment,
  createGrant,
  exercise,
  policyIdFor,
  recordDeparture,
  SHARE_NAME,
} from "./equity/index.js";

// Runs only when a devnet is up and answers (INDEXER_URL is set in ../.env by
// `just dev`, or by `just test` while it runs its own devnet).
for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}
const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (
  process.env.YACI_ADMIN_URL ?? "http://localhost:10000"
).trim();

// INDEXER_URL can outlive its devnet (Ctrl-C leaves it in ../.env), so check
// that the devnet answers. If not: skip, unless this run requires a devnet.
const requireDevnet =
  (process.env.CARDANO_INIT_REQUIRE_DEVNET ?? "").trim() !== "";
async function devnetAnswers(url: string): Promise<boolean> {
  try {
    const res = await fetch(new URL("blocks/latest", url), {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
const devnetUp = indexerUrl !== "" && (await devnetAnswers(indexerUrl));
if (indexerUrl !== "" && !devnetUp) {
  if (requireDevnet)
    throw new Error(`No devnet answers at ${indexerUrl}, but one is required`);
  console.warn(
    `INDEXER_URL is set (${indexerUrl}) but no devnet answers: skipping the devnet test.`,
  );
}

/** Ask the devnet faucet for `ada` ADA, retrying: it can refuse a request
 *  while it is busy (e.g. another test asking at the same moment). */
async function topup(provider: YaciProvider, address: string, ada: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await provider.addressTopup(address, ada);
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/** Wait until `address` holds at least `count` boxes (faucet top-ups take a block). */
async function waitForFunds(
  provider: YaciProvider,
  address: string,
  count: number,
) {
  for (let i = 0; i < 60; i++) {
    if ((await provider.fetchAddressUTxOs(address)).length >= count) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`no funds arrived at ${address}`);
}

/** A new wallet with random words. */
async function newWallet(provider: YaciProvider) {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(" ");
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words },
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  return { wallet, words, address, keyHash: resolvePaymentKeyHash(address) };
}

// The devnet converts slots to time only a few minutes ahead, so its
// transactions use a short validity window (preprod allows about a day).
const oneMinute = 60_000;

(devnetUp ? describe : describe.skip)("EquityLedger on a Yaci devnet", () => {
  it("Ana's lifecycle: record, grant, departure, exercise", async () => {
    const provider = new YaciProvider(indexerUrl, adminUrl);

    // Acme: a wallet funded by the devnet faucet (amounts in ADA)
    const acme = await newWallet(provider);
    await topup(provider, acme.address, "10"); // small box, for collateral
    await topup(provider, acme.address, "1000");
    await waitForFunds(provider, acme.address, 2);
    // Ana: only her key is needed here
    const ana = await newWallet(provider);

    const network = await resolveNetwork(
      {
        network: "preview",
        networkId: 0,
        provider: { kind: "yaci", url: indexerUrl, adminUrl },
        mnemonic: acme.words,
      },
      provider,
    );
    const builder = new TxBuilder({ network, provider });

    // build, sign with Acme's wallet, submit, wait for a block
    const built = await createEmployment(
      builder,
      acme.wallet,
      acme.keyHash,
      ana.keyHash,
      0,
    );
    await built.sign();
    await built.submit();
    await waitForTx(provider, built.txHash);

    // the record is at our address, with one seal and a datum
    const policyId = policyIdFor(acme.keyHash);
    const boxes = await provider.fetchAddressUTxOs(addressFor(acme.keyHash, 0));
    expect(boxes).toHaveLength(1);
    const seal = boxes[0]!.output.amount.find((a) =>
      a.unit.startsWith(policyId),
    );
    expect(seal?.quantity).toBe("1");
    expect(boxes[0]!.output.plutusData).toBeDefined();

    const recordSeal = seal!.unit.slice(policyId.length);

    // Acme grants Ana 1,200 options at 2 ADA, 100 every 10 minutes
    const now = BigInt(Date.now());
    const start = now - 25n * 60_000n; // 25 minutes ago: 2 steps vested by now
    const tenMinutes = 600_000n;
    const grant = await createGrant(
      builder,
      acme.wallet,
      acme.keyHash,
      {
        employeeKeyHash: ana.keyHash,
        employmentSeal: recordSeal,
        totalOptions: 1200n,
        exercisePrice: 2_000_000n,
        vestingStart: start,
        vestingPeriod: tenMinutes,
        vestingEnd: start + 12n * tenMinutes,
        exerciseWindow: 90n * 24n * 3_600_000n,
      },
      0,
    );
    await grant.sign();
    await grant.submit();
    await waitForTx(provider, grant.txHash);

    // now two boxes: the record (unchanged) and the grant
    const after = await provider.fetchAddressUTxOs(addressFor(acme.keyHash, 0));
    expect(after).toHaveLength(2);

    // Ana resigns: she records her departure herself, "now"
    await topup(provider, ana.address, "10"); // small box, for collateral
    await topup(provider, ana.address, "100");
    await waitForFunds(provider, ana.address, 2);
    const depart = await recordDeparture(
      builder,
      ana.wallet,
      acme.keyHash,
      ana.keyHash,
      ana.keyHash,
      recordSeal,
      0,
      oneMinute,
    );
    await depart.sign();
    await depart.submit();
    await waitForTx(provider, depart.txHash);

    // still two boxes: the record (now with a departure date) and the grant
    const afterDeparture = await provider.fetchAddressUTxOs(
      addressFor(acme.keyHash, 0),
    );
    expect(afterDeparture).toHaveLength(2);

    // Ana buys 100 of her 200 vested options: pays Acme 200 ADA, receives 100 SHARE
    const grantSeal = afterDeparture
      .flatMap((b) => b.output.amount)
      .map((a) => a.unit.slice(policyId.length))
      .find((s) => s !== "" && s !== recordSeal)!;
    await topup(provider, ana.address, "1000");
    await waitForFunds(provider, ana.address, 3);
    const buy = await exercise(
      builder,
      ana.wallet,
      acme.keyHash,
      acme.address,
      grantSeal,
      100n,
      0,
      oneMinute,
    );
    await buy.sign();
    await buy.submit();
    await waitForTx(provider, buy.txHash);

    const anaBoxes = await provider.fetchAddressUTxOs(ana.address);
    const shares = anaBoxes
      .flatMap((b) => b.output.amount)
      .filter((a) => a.unit === policyId + SHARE_NAME)
      .reduce((sum, a) => sum + BigInt(a.quantity), 0n);
    expect(shares).toBe(100n);
  }, 300_000);
});

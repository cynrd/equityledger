import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import { MeshWallet, TxBuilder, YaciProvider, resolvePaymentKeyHash } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { resolveNetwork, waitForTx } from "./node.js";
import { addressFor, createEmployment, createGrant, policyIdFor, recordDeparture } from "./equity/index.js";

// Runs only when a devnet is up (INDEXER_URL is set in ../.env by `just dev`).
for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}
const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();

/** Wait until `address` holds at least `count` boxes (faucet top-ups take a block). */
async function waitForFunds(provider: YaciProvider, address: string, count: number) {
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

(indexerUrl ? describe : describe.skip)("EquityLedger on a Yaci devnet", () => {
  it("Ana's lifecycle: record, grant, departure", async () => {
    const provider = new YaciProvider(indexerUrl, adminUrl);

    // Acme: a wallet funded by the devnet faucet (amounts in ADA)
    const acme = await newWallet(provider);
    await provider.addressTopup(acme.address, "10"); // small box, for collateral
    await provider.addressTopup(acme.address, "1000");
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
    const built = await createEmployment(builder, acme.wallet, acme.keyHash, ana.keyHash, 0);
    await built.sign();
    await built.submit();
    await waitForTx(provider, built.txHash);

    // the record is at our address, with one seal and a datum
    const policyId = policyIdFor(acme.keyHash);
    const boxes = await provider.fetchAddressUTxOs(addressFor(acme.keyHash, 0));
    expect(boxes).toHaveLength(1);
    const seal = boxes[0]!.output.amount.find((a) => a.unit.startsWith(policyId));
    expect(seal?.quantity).toBe("1");
    expect(boxes[0]!.output.plutusData).toBeDefined();


     const recordSeal = seal!.unit.slice(policyId.length);

    // Acme grants Ana 1,200 options at 2 ADA, 100 every 10 minutes
    const now = BigInt(Date.now());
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
        vestingStart: now,
        vestingPeriod: tenMinutes,
        vestingEnd: now + 12n * tenMinutes,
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
    await provider.addressTopup(ana.address, "10"); // small box, for collateral
    await provider.addressTopup(ana.address, "100");
    await waitForFunds(provider, ana.address, 2);
    const depart = await recordDeparture(
      builder, ana.wallet, acme.keyHash, ana.keyHash, ana.keyHash, recordSeal, 0,
    );
    await depart.sign();
    await depart.submit();
    await waitForTx(provider, depart.txHash);

    // still two boxes: the record (now with a departure date) and the grant
    const afterDeparture = await provider.fetchAddressUTxOs(addressFor(acme.keyHash, 0));
    expect(afterDeparture).toHaveLength(2);
  }, 300_000);
});
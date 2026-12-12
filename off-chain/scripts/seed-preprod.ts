// Creates EquityLedger's demo data on preprod, signed by the company (Acme):
//   Ana:   employment record, two grants, then her departure (recorded now)
//   Bruno: employment record, one grant (still employed)
//
// Run from off-chain/:  npx tsx scripts/seed-preprod.ts
// Needs off-chain/.env.local with DEMETER_API_KEY and MNEMONIC (Acme's wallet),
// and no INDEXER_URL in ../.env (otherwise it would talk to a local devnet).
//
// Progress is saved to preprod.json after every transaction, so a run that stops
// halfway continues where it left off. Everything in that file is public chain
// data (addresses, key hashes, seals, transaction hashes): safe to commit.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { TxBuilder, resolvePaymentKeyHash } from "@meshsdk/core";

import {
  addressFor,
  createEmployment,
  createGrant,
  policyIdFor,
  recordDeparture,
  type GrantTerms,
} from "../src/equity/index.js";
import {
  createWalletFromEnv,
  loadEnv,
  resolveNetwork,
  waitForTx,
} from "../src/node.js";

// ---- the demo people (public key hashes of the Lace demo wallets)
const ANA = "8b43a61dae85ab23437120f728dd168575b6a1439308775031867112";
const BRUNO = "c0d5cce17807f8fc369c17cb61e36c8466084c278c732ab7d96b2f60";

// ---- grant terms
const day = 24n * 3_600_000n;
const step = 30n * day; // options vest every 30 days
const ada = 1_000_000n; // lovelace
const utc = (date: string) => BigInt(Date.parse(`${date}T00:00:00Z`));

function terms(
  employeeKeyHash: string,
  employmentSeal: string,
  totalOptions: bigint,
  start: string,
  steps: bigint,
): GrantTerms {
  return {
    employeeKeyHash,
    employmentSeal,
    totalOptions,
    exercisePrice: 1n * ada,
    vestingStart: utc(start),
    vestingPeriod: step,
    vestingEnd: utc(start) + steps * step,
    exerciseWindow: 90n * day,
  };
}

// ---- progress file
const FILE = "preprod.json";
type Progress = Record<string, string>;
const progress: Progress = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf-8"))
  : {};
const save = () =>
  writeFileSync(FILE, `${JSON.stringify(progress, null, 2)}\n`);

// ---- connect: Demeter (preprod) + Acme's wallet
const loaded = loadEnv();
if (!loaded.ok)
  throw new Error(`Missing settings: ${loaded.missing.join(", ")}`);
if (loaded.env.provider.kind !== "blockfrost")
  throw new Error(
    "INDEXER_URL is set in ../.env: this script is for preprod only",
  );
const { wallet, provider } = await createWalletFromEnv(loaded.env);
const network = await resolveNetwork(loaded.env, provider);
const builder = new TxBuilder({ network, provider });

const acmeAddress = await wallet.getChangeAddress();
const ACME = resolvePaymentKeyHash(acmeAddress);
const policyId = policyIdFor(ACME);
Object.assign(progress, {
  network: loaded.env.network,
  company: ACME,
  contractAddress: addressFor(ACME, 0),
  policyId,
});
save();
console.log(
  `Acme ${ACME}\ncontract ${progress.contractAddress}\npolicy ${policyId}`,
);

/** Sign, submit, wait until Acme's address shows it; return the seal it created. */
async function run(
  name: string,
  build: () => Promise<Awaited<ReturnType<typeof createGrant>>>,
): Promise<string> {
  if (progress[name]) {
    console.log(`${name}: done before (${progress[name]})`);
    return progress[name];
  }
  const tx = await build();
  await tx.sign();
  await tx.submit();
  console.log(`${name}: submitted ${tx.txHash}, waiting for a block...`);
  await waitForTx(provider, tx.txHash, acmeAddress);

  // the seal this transaction put at the contract address (none for a departure)
  const outputs = await provider.fetchUTxOs(tx.txHash);
  const unit = outputs
    .flatMap((u) => u.output.amount)
    .find((a) => a.unit.startsWith(policyId))?.unit;
  progress[name] = unit ? unit.slice(policyId.length) : tx.txHash;
  progress[`${name}Tx`] = tx.txHash;
  save();
  console.log(`${name}: confirmed`);
  return progress[name];
}

// ---- the demo, in order
const anaRecord = await run("anaRecord", () =>
  createEmployment(builder, wallet, ACME, ANA, 0),
);
const brunoRecord = await run("brunoRecord", () =>
  createEmployment(builder, wallet, ACME, BRUNO, 0),
);
await run("anaHireGrant", () =>
  createGrant(
    builder,
    wallet,
    ACME,
    terms(ANA, anaRecord, 4800n, "2024-12-01", 48n),
    0,
  ),
);
await run("anaRefresherGrant", () =>
  createGrant(
    builder,
    wallet,
    ACME,
    terms(ANA, anaRecord, 1200n, "2026-06-01", 12n),
    0,
  ),
);
await run("brunoHireGrant", () =>
  createGrant(
    builder,
    wallet,
    ACME,
    terms(BRUNO, brunoRecord, 4800n, "2025-06-01", 48n),
    0,
  ),
);
// Acme records that Ana left, dated now (either side may record it)
await run("anaDeparture", () =>
  recordDeparture(builder, wallet, ACME, ACME, ANA, anaRecord, 0),
);

console.log(`\nAll done. See ${FILE}, and on Cardanoscan:`);
console.log(
  `https://preprod.cardanoscan.io/address/${progress.contractAddress}`,
);

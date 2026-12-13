// Building transactions (not signing them), one function per action:
// on-chain/lib/equityledger/create.ak, depart.ak, exercise.ak.

import {
  getOutputMinLovelace,
  guard,
  mConStr0,
  mint,
  output,
  referenceInput,
  spend,
  validity,
  type BuiltTx,
  type TxBuilder,
  type TxWallet,
  type UTxO,
} from "@meshsdk/core";

import {
  createEmploymentRedeemer,
  createGrantRedeemer,
  departedEmploymentDatum,
  departRedeemer,
  newEmploymentDatum,
  newGrantDatum,
  sealName,
  type GrantTerms,
  decodeGrant,
  decodeLeftAt,
  exerciseRedeemer,
  grantDatum,
  mintSharesRedeemer,
  SHARE_NAME,
} from "./data.js";
import { addressFor, equityFor, policyIdFor } from "./script.js";

/** Build (not yet sign) the transaction where the company creates an employee's record. */
export async function createEmployment(
  builder: TxBuilder,
  companyWallet: TxWallet,
  companyKeyHash: string,
  employeeKeyHash: string,
  networkId: 0 | 1,
): Promise<BuiltTx> {
  // the seed: any box of the company's wallet
  const { utxos } = await builder.readPayer(companyWallet);
  const seed = utxos[0];
  if (seed === undefined) throw new Error("The company wallet has no boxes");
  const seal = sealName(seed.txHash, seed.outputIndex);

  return builder.build(
    [
      spend.pubKey({ utxo: seed }),
      mint.plutus({
        script: { code: equityFor(companyKeyHash), version: "V3" },
        redeemer: {
          data: createEmploymentRedeemer(seed.txHash, seed.outputIndex),
        },
        assets: { [seal]: 1n },
      }),
      output({
        address: addressFor(companyKeyHash, networkId),
        value: {
          lovelace: 2_000_000n,
          [policyIdFor(companyKeyHash) + seal]: 1n,
        },
        datum: { type: "inline", data: newEmploymentDatum(employeeKeyHash) },
      }),
      guard.pubKey({ keyHash: companyKeyHash }),
    ],
    { payer: companyWallet },
  );
}

/** The box at our address holding the seal `seal`, or undefined. */
export async function findSealed(
  builder: TxBuilder,
  companyKeyHash: string,
  networkId: 0 | 1,
  seal: string,
): Promise<UTxO | undefined> {
  const unit = policyIdFor(companyKeyHash) + seal;
  const boxes = await builder.provider!.fetchAddressUTxOs(
    addressFor(companyKeyHash, networkId),
    unit,
  );
  return boxes[0];
}

/** Build the transaction where the company grants options, reading the employee's record. */
export async function createGrant(
  builder: TxBuilder,
  companyWallet: TxWallet,
  companyKeyHash: string,
  terms: GrantTerms,
  networkId: 0 | 1,
): Promise<BuiltTx> {
  const record = await findSealed(
    builder,
    companyKeyHash,
    networkId,
    terms.employmentSeal,
  );
  if (record === undefined)
    throw new Error("The employee's record was not found");

  const { utxos } = await builder.readPayer(companyWallet);
  const seed = utxos[0];
  if (seed === undefined) throw new Error("The company wallet has no boxes");
  const seal = sealName(seed.txHash, seed.outputIndex);

  return builder.build(
    [
      spend.pubKey({ utxo: seed }),
      referenceInput({ utxo: record }),
      mint.plutus({
        script: { code: equityFor(companyKeyHash), version: "V3" },
        redeemer: { data: createGrantRedeemer(seed.txHash, seed.outputIndex) },
        assets: { [seal]: 1n },
      }),
      output({
        address: addressFor(companyKeyHash, networkId),
        value: {
          lovelace: 2_000_000n,
          [policyIdFor(companyKeyHash) + seal]: 1n,
        },
        datum: { type: "inline", data: newGrantDatum(terms) },
      }),
      guard.pubKey({ keyHash: companyKeyHash }),
    ],
    { payer: companyWallet },
  );
}
/** Build the transaction where one side (here: the signer `signerKeyHash`) records the
 *  departure "now". The record is spent and recreated with `left_at` filled in. */
export async function recordDeparture(
  builder: TxBuilder,
  wallet: TxWallet,
  companyKeyHash: string,
  signerKeyHash: string,
  employeeKeyHash: string,
  recordSeal: string,
  networkId: 0 | 1,
  validForMs = 5 * 60_000,
): Promise<BuiltTx> {
  const record = await findSealed(
    builder,
    companyKeyHash,
    networkId,
    recordSeal,
  );
  if (record === undefined)
    throw new Error("The employee's record was not found");

  // "now" must lie inside the validity range, and the range must be at most one day wide
  const now = Date.now();
  const leftAt = BigInt(now);

  return builder.build(
    [
      spend.plutus({
        utxo: record,
        script: { code: equityFor(companyKeyHash), version: "V3" },
        redeemer: { data: departRedeemer(leftAt) },
      }),
      output({
        address: record.output.address,
        value: record.output.amount,
        datum: {
          type: "inline",
          data: departedEmploymentDatum(employeeKeyHash, leftAt),
        },
      }),
      validity({ from: now - 60_000, until: now + validForMs }),
      guard.pubKey({ keyHash: signerKeyHash }),
    ],
    { payer: wallet },
  );
}

/** The grant box a payment names: its datum, so one payment counts for one grant only. */
const paymentDatum = (grantRef: { txHash: string; outputIndex: number }) =>
  mConStr0([grantRef.txHash, grantRef.outputIndex]);

/**
 * What a purchase pays the company, in lovelace: the price (quantity x price
 * per option), raised to the least ADA the network requires in that payment
 * output when the price is smaller (min-ADA: (160 + the output's size in bytes)
 * x the coinsPerUtxoSize protocol parameter, about 1.18 ADA here). The contract
 * requires at least the price, so the few extra lovelace are allowed.
 */
export function purchasePayment(
  quantity: bigint,
  pricePerOption: bigint,
  companyAddress: string,
  grantRef: { txHash: string; outputIndex: number },
  coinsPerUtxoSize: number,
): bigint {
  const price = quantity * pricePerOption;
  const minimum = getOutputMinLovelace(
    {
      address: companyAddress,
      amount: [{ unit: "lovelace", quantity: price.toString() }],
      datum: { type: "Inline", data: { type: "Mesh", content: paymentDatum(grantRef) } },
    },
    coinsPerUtxoSize,
  );
  return price > minimum ? price : minimum;
}

/** Build the transaction where the employee buys `quantity` vested options: pays the
 *  company, receives SHARE tokens, and the grant counts them as exercised. */
export async function exercise(
  builder: TxBuilder,
  employeeWallet: TxWallet,
  companyKeyHash: string,
  companyAddress: string,
  grantSeal: string,
  quantity: bigint,
  networkId: 0 | 1,
  validForMs = 5 * 60_000,
): Promise<BuiltTx> {
  const grantBox = await findSealed(
    builder,
    companyKeyHash,
    networkId,
    grantSeal,
  );
  if (grantBox?.output.plutusData === undefined)
    throw new Error("The grant was not found");
  const grant = decodeGrant(grantBox.output.plutusData);

  const record = await findSealed(
    builder,
    companyKeyHash,
    networkId,
    grant.employmentSeal,
  );
  if (record?.output.plutusData === undefined)
    throw new Error("The employee's record was not found");
  const leftAt = decodeLeftAt(record.output.plutusData);
  if (leftAt === undefined)
    throw new Error("Options can be bought only after leaving");

  // the price, or the network's minimum for the payment output if that is more
  const params = await builder.provider!.fetchProtocolParameters(Number.NaN);
  const payment = purchasePayment(
    quantity,
    grant.exercisePrice,
    companyAddress,
    grantBox.input,
    params.coinsPerUtxoSize,
  );

  // valid strictly after the departure, and before the window closes
  const now = BigInt(Date.now());
  const from = now - 60_000n > leftAt ? now - 60_000n : leftAt + 1n;
  const windowCloses = leftAt + grant.exerciseWindow;
  const latest = now + BigInt(validForMs);
  const until = latest < windowCloses ? latest : windowCloses - 1n;

  const script = { code: equityFor(companyKeyHash), version: "V3" as const };
  return builder.build(
    [
      spend.plutus({
        utxo: grantBox,
        script,
        redeemer: { data: exerciseRedeemer(quantity) },
      }),
      output({
        address: grantBox.output.address,
        value: grantBox.output.amount,
        datum: {
          type: "inline",
          data: grantDatum({ ...grant, exercised: grant.exercised + quantity }),
        },
      }),
      referenceInput({ utxo: record }),
      mint.plutus({
        script,
        redeemer: { data: mintSharesRedeemer() },
        assets: { [SHARE_NAME]: quantity },
      }),
      // the payment names the grant box it pays for (prevents double satisfaction)
      output({
        address: companyAddress,
        value: { lovelace: payment },
        datum: { type: "inline", data: paymentDatum(grantBox.input) },
      }),
      validity({ from, until }),
      guard.pubKey({ keyHash: grant.employeeKeyHash }),
    ],
    { payer: employeeWallet },
  );
}

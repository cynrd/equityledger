// Building transactions (not signing them), one function per action:
// on-chain/lib/equityledger/create.ak, depart.ak, exercise.ak.

import {
  guard,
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
        redeemer: { data: createEmploymentRedeemer(seed.txHash, seed.outputIndex) },
        assets: { [seal]: 1n },
      }),
      output({
        address: addressFor(companyKeyHash, networkId),
        value: { lovelace: 2_000_000n, [policyIdFor(companyKeyHash) + seal]: 1n },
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
  const boxes = await builder.provider!.fetchAddressUTxOs(addressFor(companyKeyHash, networkId), unit);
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
  const record = await findSealed(builder, companyKeyHash, networkId, terms.employmentSeal);
  if (record === undefined) throw new Error("The employee's record was not found");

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
        value: { lovelace: 2_000_000n, [policyIdFor(companyKeyHash) + seal]: 1n },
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
): Promise<BuiltTx> {
  const record = await findSealed(builder, companyKeyHash, networkId, recordSeal);
  if (record === undefined) throw new Error("The employee's record was not found");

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
        datum: { type: "inline", data: departedEmploymentDatum(employeeKeyHash, leftAt) },
      }),
      validity({ from: now - 60_000, until: now + 10 * 60_000 }),
      guard.pubKey({ keyHash: signerKeyHash }),
    ],
    { payer: wallet },
  );
}

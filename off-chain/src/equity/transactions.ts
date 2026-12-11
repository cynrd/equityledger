// Building transactions (not signing them), one function per action:
// on-chain/lib/equityledger/create.ak, depart.ak, exercise.ak.

import {
  guard,
  mint,
  output,
  spend,
  type BuiltTx,
  type TxBuilder,
  type TxWallet,
} from "@meshsdk/core";

import { createEmploymentRedeemer, newEmploymentDatum, sealName } from "./data.js";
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

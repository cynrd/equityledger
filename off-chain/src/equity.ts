import {
  applyParamsToScript, mConStr0, mConStr1, resolveScriptHash, serializePlutusScript, resolveDataHash,
  guard, mint, output, spend, type BuiltTx, type TxBuilder, type TxWallet,
} from "@meshsdk/core";
import { findValidator } from "./contract.js";
import { bundledBlueprint } from "./blueprint.generated.js";

/** Our validator's compiled code, with `company` still blank. */
export const equityBlank = findValidator(bundledBlueprint!, "equity.equity.spend");

/** The finished contract for one company: `company` filled in with its key hash. */
export function equityFor(companyKeyHash: string): string {
  return applyParamsToScript(equityBlank, [mConStr0([companyKeyHash])], "Mesh");
}

/** The policy ID of a company's contract: the hash of its finished code. */
export function policyIdFor(companyKeyHash: string): string {
  return resolveScriptHash(equityFor(companyKeyHash), "V3");
}

/** The address of a company's contract, where its records and grants live.
 *  networkId: 0 = test networks (preprod, devnet), 1 = mainnet. */
export function addressFor(companyKeyHash: string, networkId: 0 | 1): string {
  const code = equityFor(companyKeyHash);
  return serializePlutusScript({ code, version: "V3" }, undefined, networkId).address;
}

/** The datum of a new employment record: this employee, still employed. */
export function newEmploymentDatum(employeeKeyHash: string) {
  return mConStr0([mConStr0([mConStr0([employeeKeyHash]), mConStr1([])])]);
}

/** The seal's token name: hash of the seed box spent to create it (same as seal.ak). */
export function sealName(seedTxHash: string, seedIndex: number): string {
  return resolveDataHash(mConStr0([seedTxHash, seedIndex]));
}

/** Mint redeemer: "create an employment record from this seed". */
export function createEmploymentRedeemer(seedTxHash: string, seedIndex: number) {
  return mConStr0([mConStr0([seedTxHash, seedIndex])]);
}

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
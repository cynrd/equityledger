// Which contract, which address: the equity validator (on-chain/validators/equity.ak)
// with the company's key filled in.

import {
  applyParamsToScript,
  mConStr0,
  resolveScriptHash,
  serializePlutusScript,
} from "@meshsdk/core";

import { bundledBlueprint } from "../blueprint.generated.js";
import { findValidator } from "../contract.js";

/** Our validator's compiled code, with `company` still blank. */
export const equityBlank = findValidator(
  bundledBlueprint!,
  "equity.equity.spend",
);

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
  return serializePlutusScript({ code, version: "V3" }, undefined, networkId)
    .address;
}

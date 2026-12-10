use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use contracts_library/authorization

pub fn seal_name(seed: OutputReference) -> ByteArray {
  crypto.blake2b_256(cbor.serialise(seed))
}

pub fn validate_create(
  company: Credential,
  seed: OutputReference,
  policy_id: PolicyId,
  self: Transaction,
) -> Bool {
  let seed_spent = list.any(
    self.inputs,
    fn(input) { input.output_reference == seed },
  )
  let by_company = authorization.is_authorized(
    company,
    self.extra_signatories,
    self.withdrawals,
  )
  let name = seal_name(seed)
  let minted_one_seal = assets.tokens(self.mint, policy_id) == dict.insert(
    dict.empty,
    name,
    1,
  )
  expect [box] = list.filter(
    self.outputs,
    fn(output) { output.address.payment_credential == Script(policy_id) },
  )
  let only_ada_and_seal = assets.without_lovelace(box.value) == assets.from_asset(
    policy_id,
    name,
    1,
  )
  seed_spent && by_company && minted_one_seal && only_ada_and_seal
}

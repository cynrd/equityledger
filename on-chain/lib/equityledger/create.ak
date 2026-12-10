use aiken/cbor
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, OutputReference, Transaction}
use contracts_library/authorization
use equityledger/types.{Grant}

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
  expect InlineDatum(data) = box.datum
  expect grant: Grant = data
  and {
    seed_spent,
    by_company,
    minted_one_seal,
    only_ada_and_seal,
    starts_clean(grant),
  }
}

/// A new grant: nothing exercised, still employed, and a schedule made of
/// whole steps.
fn starts_clean(grant: Grant) -> Bool {
  and {
    grant.exercised == 0,
    grant.left_at == None,
    grant.total_options > 0,
    grant.exercise_price >= 0,
    grant.exercise_window > 0,
    grant.vesting_period > 0,
    grant.vesting_start < grant.vesting_end,
    ( grant.vesting_end - grant.vesting_start ) % grant.vesting_period == 0,
  }
}

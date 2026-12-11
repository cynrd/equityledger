use aiken/collection/dict
use aiken/collection/list
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, OutputReference, Transaction}
use contracts_library/authorization
use equityledger/employment.{find_record}
use equityledger/seal.{seal_name}
use equityledger/types.{EmploymentDatum, EquityDatum, Grant, GrantDatum}

/// A new employment record: the employee is still employed.
pub fn validate_create_employment(
  company: Credential,
  seed: OutputReference,
  policy_id: PolicyId,
  self: Transaction,
) -> Bool {
  let (sealed_ok, datum) = new_sealed_box(company, seed, policy_id, self)
  expect EmploymentDatum(employment) = datum
  and {
    sealed_ok,
    employment.left_at == None,
  }
}

/// A new grant, linked to the employment record of the same employee, who
/// still works at the company.
pub fn validate_create_grant(
  company: Credential,
  seed: OutputReference,
  policy_id: PolicyId,
  self: Transaction,
) -> Bool {
  let (sealed_ok, datum) = new_sealed_box(company, seed, policy_id, self)
  expect GrantDatum(grant) = datum
  let record = find_record(self, policy_id, grant.employment)
  and {
    sealed_ok,
    starts_clean(grant),
    record.employee == grant.employee,
    record.left_at == None,
  }
}

/// The company spends `seed`, mints exactly one seal named after it, and puts
/// it in the one new box at our address, together with ADA only.
/// Returns whether all that holds, and the new box's datum.
fn new_sealed_box(
  company: Credential,
  seed: OutputReference,
  policy_id: PolicyId,
  self: Transaction,
) -> (Bool, EquityDatum) {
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
  expect datum: EquityDatum = data
  (and {
      seed_spent,
      by_company,
      minted_one_seal,
      only_ada_and_seal,
    }, datum)
}

/// A new grant: nothing exercised, and a schedule made of whole, equal steps.
fn starts_clean(grant: Grant) -> Bool {
  and {
    grant.exercised == 0,
    grant.total_options > 0,
    grant.exercise_price >= 0,
    grant.exercise_window > 0,
    grant.vesting_period > 0,
    grant.vesting_start < grant.vesting_end,
    ( grant.vesting_end - grant.vesting_start ) % grant.vesting_period == 0,
    // every step vests the same number of options
    grant.total_options % (
      ( grant.vesting_end - grant.vesting_start ) / grant.vesting_period
    ) == 0,
  }
}

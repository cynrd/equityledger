use aiken/collection/dict
use aiken/collection/list
use aiken/collection/pairs
use aiken/interval
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, OutputReference, Spend, Transaction}
use contracts_library/authorization
use equityledger/employment.{find_record}
use equityledger/seal.{is_sealed}
use equityledger/types.{
  EquityDatum, Exercise, Grant, GrantDatum, SpendAction, share_name,
}
use equityledger/vesting.{vested}

/// Spend side of an exercise: the grant box being spent. The departure date
/// comes from the employee's employment record, read as a reference input.
pub fn validate_exercise(
  company: Credential,
  grant: Grant,
  quantity: Int,
  own_ref: OutputReference,
  self: Transaction,
) -> Bool {
  expect Some(own_input) = transaction.find_input(self.inputs, own_ref)
  let own_address = own_input.output.address
  expect Script(own_hash) = own_address.payment_credential
  expect [new_box] = list.filter(
    self.outputs,
    fn(output) { output.address == own_address },
  )
  expect InlineDatum(data) = new_box.datum
  expect new_datum: EquityDatum = data

  let by_employee = authorization.is_authorized(
    grant.employee,
    self.extra_signatories,
    self.withdrawals,
  )
  // model B: only after leaving, and only until the window closes. The
  // record belongs to grant.employee: checked when the grant was created, and
  // a departure cannot change the record's employee.
  let record = find_record(self, own_hash, grant.employment)
  expect Some(left_at) = record.left_at
  let window_closes = left_at + grant.exercise_window
  let total_exercised = grant.exercised + quantity

  // the company receives quantity x price in one output that names this
  // grant box, so the same payment cannot be counted for anything else
  let price_to_pay = quantity * grant.exercise_price
  let company_paid = list.any(
    self.outputs,
    fn(output) {
      and {
        output.address.payment_credential == company,
        assets.lovelace_of(output.value) >= price_to_pay,
        output.datum == InlineDatum(own_ref),
      }
    },
  )

  let boxes_spent = list.filter(
    self.inputs,
    fn(input) { input.output.address.payment_credential == Script(own_hash) },
  )

  and {
    by_employee,
    is_sealed(own_input.output, own_hash),
    list.length(boxes_spent) == 1,
    interval.is_entirely_after(self.validity_range, left_at),
    interval.is_entirely_before(self.validity_range, window_closes),
    quantity > 0,
    total_exercised <= vested(grant, record.left_at, left_at),
    new_datum == GrantDatum(Grant { ..grant, exercised: total_exercised }),
    company_paid,
    new_box.value == own_input.output.value,
    mints_exactly(self, own_hash, quantity),
  }
}

/// Mint side of an exercise: SHARE tokens may only appear when the one box
/// being spent is spent with `Exercise`, for the same quantity. Without this,
/// a Depart transaction could also mint shares (other-redeemer attack).
pub fn validate_mint_shares(policy_id: PolicyId, self: Transaction) -> Bool {
  expect [grant_input] = list.filter(
    self.inputs,
    fn(input) { input.output.address.payment_credential == Script(policy_id) },
  )
  expect Some(redeemer) = pairs.get_first(
    self.redeemers,
    Spend(grant_input.output_reference),
  )
  expect action: SpendAction = redeemer
  expect Exercise { quantity } = action
  mints_exactly(self, policy_id, quantity)
}

/// Our policy mints `quantity` SHARE and nothing else in this transaction.
fn mints_exactly(self: Transaction, policy_id: PolicyId, quantity: Int) -> Bool {
  assets.tokens(self.mint, policy_id) == dict.insert(
    dict.empty,
    share_name,
    quantity,
  )
}

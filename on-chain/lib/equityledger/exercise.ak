use aiken/collection/list
use aiken/interval
use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, OutputReference, Transaction}
use contracts_library/authorization
use equityledger/depart.{is_sealed}
use equityledger/types.{Grant}
use equityledger/vesting.{vested}

/// Spend side of an exercise: the grant box being spent.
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
  expect new_grant: Grant = data

  let by_employee = authorization.is_authorized(
    grant.employee,
    self.extra_signatories,
    self.withdrawals,
  )
  // model B: only after leaving, and only until the window closes
  expect Some(left_at) = grant.left_at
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

  let grant_boxes_spent = list.filter(
    self.inputs,
    fn(input) { input.output.address.payment_credential == Script(own_hash) },
  )

  and {
    by_employee,
    is_sealed(own_input.output, own_hash),
    list.length(grant_boxes_spent) == 1,
    interval.is_entirely_after(self.validity_range, left_at),
    interval.is_entirely_before(self.validity_range, window_closes),
    quantity > 0,
    total_exercised <= vested(grant, left_at),
    new_grant == Grant { ..grant, exercised: total_exercised },
    company_paid,
    new_box.value == own_input.output.value,
  }
}

/// Mint side of an exercise: the SHARE tokens being created.
pub fn validate_mint_shares(policy_id: PolicyId, self: Transaction) -> Bool {
  True
}

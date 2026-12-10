use aiken/collection/dict
use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Credential, Script}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Output, OutputReference, Transaction, ValidityRange,
}
use contracts_library/authorization
use equityledger/types.{Grant}

/// How wide the validity range may be when one party records "now": 1 day.
const one_day: Int = 86_400_000

pub fn validate_depart(
  company: Credential,
  grant: Grant,
  left_at: Int,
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

  let by_company = authorization.is_authorized(
    company,
    self.extra_signatories,
    self.withdrawals,
  )
  let by_employee = authorization.is_authorized(
    grant.employee,
    self.extra_signatories,
    self.withdrawals,
  )
  let date_ok = if by_company && by_employee {
    True
  } else {
    is_now(self.validity_range, left_at)
  }

  and {
    by_company || by_employee,
    date_ok,
    grant.left_at == None,
    is_sealed(own_input.output, own_hash),
    new_box.value == own_input.output.value,
    new_grant == Grant { ..grant, left_at: Some(left_at) },
  }
}

/// `time` lies inside the transaction's validity range, and that range is at
/// most one day wide, so `time` is "now" give or take a day.
fn is_now(range: ValidityRange, time: Int) -> Bool {
  when (range.lower_bound.bound_type, range.upper_bound.bound_type) is {
    (Finite(from), Finite(to)) -> and {
        from <= time,
        time <= to,
        to - from <= one_day,
      }
    _ -> False
  }
}

/// A real grant box holds exactly one token of our policy: its seal.
pub fn is_sealed(box: Output, own_policy: ByteArray) -> Bool {
  when dict.to_pairs(assets.tokens(box.value, own_policy)) is {
    [Pair(_, 1)] -> True
    _ -> False
  }
}

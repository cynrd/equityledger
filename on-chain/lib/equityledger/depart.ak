use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Credential, Script}
use cardano/transaction.{
  InlineDatum, OutputReference, Transaction, ValidityRange,
}
use contracts_library/authorization
use equityledger/seal.{is_sealed}
use equityledger/types.{Employment, EmploymentDatum, EquityDatum}

/// How wide the validity range may be when one party records "now": 1 day.
const one_day: Int = 86_400_000

/// Record the departure in the employment record. All the employee's grants
/// read this record, so the date is the same for all of them.
pub fn validate_depart(
  company: Credential,
  record: Employment,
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
  expect new_datum: EquityDatum = data

  let by_company = authorization.is_authorized(
    company,
    self.extra_signatories,
    self.withdrawals,
  )
  let by_employee = authorization.is_authorized(
    record.employee,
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
    record.left_at == None,
    is_sealed(own_input.output, own_hash),
    new_box.value == own_input.output.value,
    new_datum == EmploymentDatum(
      Employment { ..record, left_at: Some(left_at) },
    ),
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

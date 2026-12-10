use aiken/collection/list
use cardano/address.{Script}
use cardano/assets.{AssetName, PolicyId}
use cardano/transaction.{InlineDatum, Transaction}
use equityledger/seal.{holds_seal}
use equityledger/types.{Employment, EmploymentDatum, EquityDatum}

/// The employment record a grant links to. It is read, not spent: the
/// transaction lists it as a reference input. It must be the one box at our
/// address holding the seal `name`, so nobody can show a record of their own.
pub fn find_record(
  self: Transaction,
  policy: PolicyId,
  name: AssetName,
) -> Employment {
  expect [record] = list.filter(
    self.reference_inputs,
    fn(input) {
      and {
        input.output.address.payment_credential == Script(policy),
        holds_seal(input.output, policy, name),
      }
    },
  )
  expect InlineDatum(data) = record.output.datum
  expect datum: EquityDatum = data
  expect EmploymentDatum(employment) = datum
  employment
}

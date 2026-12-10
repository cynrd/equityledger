use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction}
use equity
use equityledger/fixtures.{company, departed, exercise_tx, grant_ref, policy}
use equityledger/types.{Exercise, MintShares}

/// A real exercise runs both handlers: spend (the grant box) and mint (shares).
fn exercise(quantity: Int, tx) -> Bool {
  and {
    equity.equity.spend(
      company(),
      Some(departed()),
      Exercise { quantity },
      grant_ref,
      tx,
    ),
    equity.equity.mint(company(), MintShares, policy, tx),
  }
}

test ana_exercises_100() {
  exercise(100, exercise_tx(100))
}

// --- E2: who, and which box ---

// only the employee named in the grant can exercise it
test eve_cannot_exercise_anas_grant() fail {
  let tx = exercise_tx(100)
  exercise(100, Transaction { ..tx, extra_signatories: ["eve"] })
}

// a box at our address without the seal is not a real grant
test fake_grant_box_cannot_be_exercised() fail {
  let tx = exercise_tx(100)
  expect [input] = tx.inputs
  let unsealed = Output {
    ..input.output,
    value: assets.from_lovelace(2_000_000),
  }
  exercise(
    100,
    Transaction { ..tx, inputs: [Input { ..input, output: unsealed }] },
  )
}

// two grant boxes in one transaction could share one payment
// (double satisfaction), so only one grant box may be spent at a time
test cannot_exercise_two_grants_at_once() fail {
  let tx = exercise_tx(100)
  expect [input] = tx.inputs
  let second = Input {
    ..input,
    output_reference: OutputReference {
      transaction_id: "grant-tx",
      output_index: 1,
    },
  }
  exercise(100, Transaction { ..tx, inputs: [input, second] })
}

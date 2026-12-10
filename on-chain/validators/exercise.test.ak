use aiken/collection/list
use aiken/interval
use cardano/address
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Spend, Transaction,
}
use equity
use equityledger/fixtures.{
  acme_seed, company, departed, exercise_tx, grant, grant_box, grant_ref, policy,
}
use equityledger/seal.{seal_name}
use equityledger/types.{Depart, Exercise, Grant, MintShares, share_name}

/// A real exercise runs both handlers: spend (the grant box) and mint (shares).
fn exercise(quantity: Int, tx: Transaction) -> Bool {
  exercise_grant(departed(), quantity, tx)
}

/// The same, for a grant box holding `grant` as its datum.
fn exercise_grant(grant: Grant, quantity: Int, tx: Transaction) -> Bool {
  and {
    equity.equity.spend(
      company(),
      Some(grant),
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

// --- E3: when? (Ana left at 250; her window closes at 250 + 500 = 750) ---

// model B: no exercising while still employed
test cannot_exercise_while_employed() fail {
  exercise_grant(grant(), 100, exercise_tx(100))
}

// an agreed future leaving date (450) has not arrived yet at 300-400
test cannot_exercise_before_the_leaving_date() fail {
  exercise_grant(
    Grant { ..departed(), left_at: Some(450) },
    100,
    exercise_tx(100),
  )
}

// after the window, the options can no longer be exercised
test cannot_exercise_after_the_window() fail {
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction { ..tx, validity_range: interval.between(800, 900) },
  )
}

// a time range that reaches past the window's end (750) is not good enough
test cannot_exercise_with_a_range_past_the_window() fail {
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction { ..tx, validity_range: interval.between(700, 800) },
  )
}

// --- E4: how many? (Ana left at 250: 2 steps, so 200 options vested) ---

// exercising everything that vested is fine
test ana_exercises_all_200() {
  exercise(200, exercise_tx(200))
}

test cannot_exercise_more_than_vested() fail {
  exercise(201, exercise_tx(201))
}

test cannot_exercise_zero() fail {
  exercise(0, exercise_tx(0))
}

// a negative quantity would lower `exercised` and free up options again
test cannot_exercise_a_negative_quantity() fail {
  exercise(-50, exercise_tx(-50))
}

// 150 already exercised + 100 more = 250 > 200 vested
test cannot_exercise_beyond_vested_over_two_rounds() fail {
  let before = Grant { ..departed(), exercised: 150 }
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  let after = grant_box(Grant { ..departed(), exercised: 250 })
  exercise_grant(before, 100, Transaction { ..tx, outputs: [after, payment] })
}

// the grant box must record the exercise, or Ana could repeat it forever
test grant_box_must_count_the_exercise() fail {
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  exercise(100, Transaction { ..tx, outputs: [grant_box(departed()), payment] })
}

test exercise_cannot_change_other_fields() fail {
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  let changed = grant_box(
    Grant { ..departed(), exercised: 100, total_options: 5000 },
  )
  exercise(100, Transaction { ..tx, outputs: [changed, payment] })
}

// --- E5: is the company paid? (100 options x 2 ADA = 200 ADA) ---

test company_must_be_paid() fail {
  let tx = exercise_tx(100)
  expect [box, _] = tx.outputs
  exercise(100, Transaction { ..tx, outputs: [box] })
}

test company_must_be_paid_in_full() fail {
  let tx = exercise_tx(100)
  expect [box, payment] = tx.outputs
  let short = Output { ..payment, value: assets.from_lovelace(199_999_999) }
  exercise(100, Transaction { ..tx, outputs: [box, short] })
}

test payment_must_go_to_the_company() fail {
  let tx = exercise_tx(100)
  expect [box, payment] = tx.outputs
  let to_eve = Output {
    ..payment,
    address: address.from_verification_key("eve"),
  }
  exercise(100, Transaction { ..tx, outputs: [box, to_eve] })
}

// the payment names the grant box it pays for; an untagged payment could be
// counted by another contract in the same transaction (double satisfaction)
test payment_must_name_the_grant_box() fail {
  let tx = exercise_tx(100)
  expect [box, payment] = tx.outputs
  let untagged = Output { ..payment, datum: NoDatum }
  exercise(100, Transaction { ..tx, outputs: [box, untagged] })
}

test payment_cannot_name_another_grant_box() fail {
  let tx = exercise_tx(100)
  expect [box, payment] = tx.outputs
  let other = Output {
    ..payment,
    datum: InlineDatum(
      OutputReference { transaction_id: "other-grant", output_index: 0 },
    ),
  }
  exercise(100, Transaction { ..tx, outputs: [box, other] })
}

// the grant box keeps its 2 ADA and its seal
test grant_box_keeps_its_value() fail {
  let tx = exercise_tx(100)
  expect [box, payment] = tx.outputs
  let poorer = Output {
    ..box,
    value: assets.add(box.value, "", "", -1_000_000),
  }
  exercise(100, Transaction { ..tx, outputs: [poorer, payment] })
}

// --- E6: where do the shares come from? ---

// a real exercise also sends Ana her shares and her change
test ana_receives_her_shares_and_change() {
  let tx = exercise_tx(100)
  let to_ana = Output {
    address: address.from_verification_key("ana"),
    value: assets.add(assets.from_lovelace(50_000_000), policy, share_name, 100),
    datum: NoDatum,
    reference_script: None,
  }
  exercise(100, Transaction { ..tx, outputs: tx.outputs |> list.push(to_ana) })
}

test cannot_mint_more_shares_than_exercised() fail {
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction { ..tx, mint: assets.from_asset(policy, share_name, 150) },
  )
}

// Ana paid for 100; she must receive 100
test must_mint_all_exercised_shares() fail {
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction { ..tx, mint: assets.from_asset(policy, share_name, 50) },
  )
}

test cannot_mint_a_seal_with_the_shares() fail {
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction {
      ..tx,
      mint: assets.add(tx.mint, policy, seal_name(acme_seed), 1),
    },
  )
}

// other-redeemer attack: a departure transaction that also mints shares
test cannot_mint_shares_in_a_departure() fail {
  let tx = exercise_tx(100)
  let depart: Data = Depart { left_at: 350 }
  equity.equity.mint(
    company(),
    MintShares,
    policy,
    Transaction { ..tx, redeemers: [Pair(Spend(grant_ref), depart)] },
  )
}

test cannot_mint_shares_without_a_grant_box() fail {
  let tx = exercise_tx(100)
  equity.equity.mint(
    company(),
    MintShares,
    policy,
    Transaction { ..tx, inputs: [], redeemers: [] },
  )
}

// --- security pass 1 ---

// missing-utxo-authentication: SHARE tokens are fungible and Ana owns some.
// A box holding 1 SHARE "looks sealed" (one token of our policy, quantity 1).
// With a fake datum (price 0, huge total) it must not allow minting shares.
test a_share_token_is_not_a_seal() fail {
  let fake_grant = Grant {
    ..departed(),
    total_options: 1_000_000,
    exercise_price: 0,
  }
  let fake_box = Output {
    ..grant_box(fake_grant),
    value: assets.add(assets.from_lovelace(2_000_000), policy, share_name, 1),
  }
  let tx = exercise_tx(100)
  expect [input] = tx.inputs
  expect [_, payment] = tx.outputs
  exercise_grant(
    fake_grant,
    100,
    Transaction {
      ..tx,
      inputs: [Input { ..input, output: fake_box }],
      outputs: [
        Output {
          ..fake_box,
          datum: InlineDatum(Grant { ..fake_grant, exercised: 100 }),
        },
        payment,
      ],
    },
  )
}

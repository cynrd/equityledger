use aiken/collection/list
use aiken/interval
use cardano/address.{VerificationKey}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Spend, Transaction,
}
use equity
use equityledger/fixtures.{
  acme_seed, company, employment, exercise_tx, grant, grant_box, grant_ref, left,
  policy, record_box, record_input, sealed_box,
}
use equityledger/seal.{seal_name}
use equityledger/types.{
  Depart, Employment, EmploymentDatum, Exercise, Grant, GrantDatum, MintShares,
  share_name,
}

/// A real exercise runs both handlers: spend (the grant box) and mint (shares).
fn exercise(quantity: Int, tx: Transaction) -> Bool {
  exercise_grant(grant(), quantity, tx)
}

/// The same, for a grant box holding `grant` as its datum.
fn exercise_grant(grant: Grant, quantity: Int, tx: Transaction) -> Bool {
  and {
    equity.equity.spend(
      company(),
      Some(GrantDatum(grant)),
      Exercise { quantity },
      grant_ref,
      tx,
    ),
    equity.equity.mint(company(), MintShares, policy, tx),
  }
}

/// The exercise transaction, reading `record` as Ana's employment record.
fn with_record(tx: Transaction, record: Employment) -> Transaction {
  Transaction { ..tx, reference_inputs: [record_input(record)] }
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

// exercising works on a grant only, never on an employment record
test exercise_cannot_spend_a_record() fail {
  equity.equity.spend(
    company(),
    Some(EmploymentDatum(left(250))),
    Exercise { quantity: 100 },
    grant_ref,
    exercise_tx(100),
  )
}

// --- E3: when? (Ana left at 250; her window closes at 250 + 500 = 750) ---

// model B: no exercising while still employed
test cannot_exercise_while_employed() fail {
  exercise(100, with_record(exercise_tx(100), employment()))
}

// an agreed future leaving date (450) has not arrived yet at 300-400
test cannot_exercise_before_the_leaving_date() fail {
  exercise(100, with_record(exercise_tx(100), left(450)))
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

// --- E3b: the employment record (where the leaving date comes from) ---

test exercise_needs_the_employment_record() fail {
  let tx = exercise_tx(100)
  exercise(100, Transaction { ..tx, reference_inputs: [] })
}

// Ana still works at Acme. Bruno left long ago. She cannot show his record
// as if it were hers: the grant names her record's seal.
test cannot_use_another_employees_record() fail {
  let bruno_seal = seal_name(
    OutputReference { transaction_id: "bruno-tx", output_index: 0 },
  )
  let brunos_record = sealed_box(
    bruno_seal,
    EmploymentDatum(
      Employment { employee: VerificationKey("bruno"), left_at: Some(100) },
    ),
  )
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction {
      ..tx,
      reference_inputs: [
        Input { ..record_input(employment()), output: brunos_record },
      ],
    },
  )
}

// Ana makes her own "I left" box at our address, without the seal
test cannot_use_an_unsealed_copy_of_the_record() fail {
  let fake = Output {
    ..record_box(left(250)),
    value: assets.from_lovelace(2_000_000),
  }
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction {
      ..tx,
      reference_inputs: [Input { ..record_input(left(250)), output: fake }],
    },
  )
}

// the point of design B: Ana's second grant reads the same record, so one
// departure (at 250) applies to both grants
test one_departure_covers_every_grant() {
  let second_seal = seal_name(
    OutputReference { transaction_id: "acme-wallet-tx", output_index: 2 },
  )
  let second = sealed_box(second_seal, GrantDatum(grant()))
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  exercise(
    100,
    Transaction {
      ..tx,
      inputs: [Input { output_reference: grant_ref, output: second }],
      outputs: [
        sealed_box(second_seal, GrantDatum(Grant { ..grant(), exercised: 100 })),
        payment,
      ],
    },
  )
}

// ...and its vesting also stopped at 250: 200 vested, so 201 is too many
test second_grant_stops_vesting_too() fail {
  let second_seal = seal_name(
    OutputReference { transaction_id: "acme-wallet-tx", output_index: 2 },
  )
  let second = sealed_box(second_seal, GrantDatum(grant()))
  let tx = exercise_tx(201)
  expect [_, payment] = tx.outputs
  exercise(
    201,
    Transaction {
      ..tx,
      inputs: [Input { output_reference: grant_ref, output: second }],
      outputs: [
        sealed_box(second_seal, GrantDatum(Grant { ..grant(), exercised: 201 })),
        payment,
      ],
    },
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
  let before = Grant { ..grant(), exercised: 150 }
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  let after = grant_box(Grant { ..grant(), exercised: 250 })
  exercise_grant(before, 100, Transaction { ..tx, outputs: [after, payment] })
}

// the grant box must record the exercise, or Ana could repeat it forever
test grant_box_must_count_the_exercise() fail {
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  exercise(100, Transaction { ..tx, outputs: [grant_box(grant()), payment] })
}

test exercise_cannot_change_other_fields() fail {
  let tx = exercise_tx(100)
  expect [_, payment] = tx.outputs
  let changed = grant_box(
    Grant { ..grant(), exercised: 100, total_options: 5000 },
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
    ..grant(),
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
          datum: InlineDatum(GrantDatum(Grant { ..fake_grant, exercised: 100 })),
        },
        payment,
      ],
    },
  )
}

// --- security pass 2 (design B) ---

// SHARE tokens again: a grant whose `employment` names SHARE (a buggy app)
// must not accept a box holding 1 SHARE, which anyone can make, as its record
test a_share_token_is_not_a_record_seal() fail {
  let linked_to_share = Grant { ..grant(), employment: share_name }
  let fake_record = Output {
    ..record_box(left(250)),
    value: assets.add(assets.from_lovelace(2_000_000), policy, share_name, 1),
  }
  let tx = exercise_tx(100)
  expect [input] = tx.inputs
  expect [_, payment] = tx.outputs
  exercise_grant(
    linked_to_share,
    100,
    Transaction {
      ..tx,
      inputs: [Input { ..input, output: grant_box(linked_to_share) }],
      reference_inputs: [
        Input { ..record_input(left(250)), output: fake_record },
      ],
      outputs: [grant_box(Grant { ..linked_to_share, exercised: 100 }), payment],
    },
  )
}

// Ana still works at Acme, but a second record of hers exists (say Acme
// created one by mistake) saying she left. Only the record the grant names
// counts.
test cannot_use_another_record_of_the_same_employee() fail {
  let other_seal = seal_name(
    OutputReference { transaction_id: "duplicate-tx", output_index: 0 },
  )
  let tx = exercise_tx(100)
  exercise(
    100,
    Transaction {
      ..tx,
      reference_inputs: [
        Input {
          ..record_input(left(250)),
          output: sealed_box(other_seal, EmploymentDatum(left(250))),
        },
      ],
    },
  )
}

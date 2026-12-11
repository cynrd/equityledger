use cardano/address.{VerificationKey}
use cardano/assets
use cardano/transaction.{Input, Output, OutputReference, Transaction}
use equity
use equityledger/fixtures.{
  acme_seed, company, create_record_tx, create_tx, employment, grant, left,
  policy, record_box, record_input, record_seed,
}
use equityledger/seal.{seal_name}
use equityledger/types.{
  CreateEmployment, CreateGrant, Employment, Grant, share_name,
}

fn create_record(tx: Transaction) -> Bool {
  equity.equity.mint(
    company(),
    CreateEmployment { seed: record_seed },
    policy,
    tx,
  )
}

fn create_grant(tx: Transaction) -> Bool {
  equity.equity.mint(company(), CreateGrant { seed: acme_seed }, policy, tx)
}

// --- employment records ---

test acme_creates_employment_record() {
  create_record(create_record_tx("acme", employment()))
}

test eve_cannot_create_employment_record() fail {
  create_record(create_record_tx("eve", employment()))
}

// a new record starts with the employee still employed
test record_starts_employed() fail {
  create_record(create_record_tx("acme", left(0)))
}

test record_seed_must_be_spent() fail {
  equity.equity.mint(
    company(),
    CreateEmployment {
      seed: OutputReference { transaction_id: "old-acme-tx", output_index: 0 },
    },
    policy,
    create_record_tx("acme", employment()),
  )
}

// --- grants ---

test acme_creates_grant() {
  create_grant(create_tx("acme", grant()))
}

// only the company can create grants
test eve_cannot_create_grant() fail {
  create_grant(create_tx("eve", grant()))
}

// "old-acme-tx" isnt part of the inputs so it should fail
test seed_must_be_spent() fail {
  equity.equity.mint(
    company(),
    CreateGrant {
      seed: OutputReference { transaction_id: "old-acme-tx", output_index: 0 },
    },
    policy,
    create_tx("acme", grant()),
  )
}

// minting anything besides the one seal (e.g. unpaid shares) must fail
test cannot_mint_extra_shares_at_creation() fail {
  let tx = create_tx("acme", grant())
  let name = seal_name(acme_seed)
  create_grant(
    Transaction {
      ..tx,
      mint: assets.add(
        assets.from_asset(policy, name, 1),
        policy,
        "SHARE",
        1000,
      ),
    },
  )
}

// the seal must stay in the grant box, not go to Acme's own wallet
test seal_must_go_to_grant_box() fail {
  let tx = create_tx("acme", grant())
  expect [box] = tx.outputs
  let to_acme = Output { ..box, address: address.from_verification_key("acme") }
  create_grant(Transaction { ..tx, outputs: [to_acme] })
}

// the grant box may hold only ADA and the seal (unbounded value)
test cannot_create_with_junk_tokens() fail {
  let tx = create_tx("acme", grant())
  expect [box] = tx.outputs
  let junk_box = Output {
    ..box,
    value: assets.add(box.value, "junk-policy", "junk", 10_000),
  }
  create_grant(Transaction { ..tx, outputs: [junk_box] })
}

// nothing can be exercised before the grant exists
test cannot_create_already_exercised() fail {
  create_grant(create_tx("acme", Grant { ..grant(), exercised: 5 }))
}

// vesting must end exactly on a step (1250 is not)
test cannot_create_with_partial_steps() fail {
  create_grant(create_tx("acme", Grant { ..grant(), vesting_end: 1250 }))
}

// 1,000 options over 12 steps would vest 83 or 84 per step: refused
test cannot_create_with_uneven_steps() fail {
  create_grant(create_tx("acme", Grant { ..grant(), total_options: 1000 }))
}

// 1,008 options over 12 steps: 84 per step
test acme_creates_grant_with_equal_steps() {
  create_grant(create_tx("acme", Grant { ..grant(), total_options: 1008 }))
}

// vesting must end after it starts
test cannot_create_ending_before_start() fail {
  create_grant(create_tx("acme", Grant { ..grant(), vesting_end: 0 }))
}

// a step must last some time
test cannot_create_with_zero_period() fail {
  create_grant(create_tx("acme", Grant { ..grant(), vesting_period: 0 }))
}

// a grant must give at least one option
test cannot_create_without_options() fail {
  create_grant(create_tx("acme", Grant { ..grant(), total_options: 0 }))
}

// the employee must get time to exercise after leaving
test cannot_create_without_exercise_window() fail {
  create_grant(create_tx("acme", Grant { ..grant(), exercise_window: 0 }))
}

// the exercise price cannot be negative
test cannot_create_with_negative_price() fail {
  create_grant(create_tx("acme", Grant { ..grant(), exercise_price: -1 }))
}

// --- the link between a grant and an employment record ---

test grant_needs_an_employment_record() fail {
  let tx = create_tx("acme", grant())
  create_grant(Transaction { ..tx, reference_inputs: [] })
}

// Ana's grant cannot point to Bruno's record
test grant_cannot_link_another_employees_record() fail {
  let tx = create_tx("acme", grant())
  let bruno = Employment { employee: VerificationKey("bruno"), left_at: None }
  create_grant(Transaction { ..tx, reference_inputs: [record_input(bruno)] })
}

// a box at our address that looks like Ana's record but has no seal
test grant_cannot_link_an_unsealed_record() fail {
  let tx = create_tx("acme", grant())
  let unsealed = Output {
    ..record_box(employment()),
    value: assets.from_lovelace(2_000_000),
  }
  create_grant(
    Transaction {
      ..tx,
      reference_inputs: [
        Input { ..record_input(employment()), output: unsealed },
      ],
    },
  )
}

// no new grants for someone who already left
test cannot_grant_after_the_employee_left() fail {
  let tx = create_tx("acme", grant())
  create_grant(
    Transaction { ..tx, reference_inputs: [record_input(left(100))] },
  )
}

// a box holding 1 SHARE (anyone with shares can make one) is not a record
test grant_cannot_link_a_share_token() fail {
  let linked_to_share = Grant { ..grant(), employment: share_name }
  let tx = create_tx("acme", linked_to_share)
  let fake = Output {
    ..record_box(employment()),
    value: assets.add(assets.from_lovelace(2_000_000), policy, share_name, 1),
  }
  create_grant(
    Transaction {
      ..tx,
      reference_inputs: [Input { ..record_input(employment()), output: fake }],
    },
  )
}

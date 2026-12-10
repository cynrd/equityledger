use cardano/address
use cardano/assets
use cardano/transaction.{Output, OutputReference, Transaction}
use equity
use equityledger/create.{seal_name}
use equityledger/fixtures.{acme_seed, company, create_tx, grant, policy}
use equityledger/types.{CreateGrant, Grant}

test acme_creates_grant() {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", grant()),
  )
}

// only the company can create grants
test eve_cannot_create_grant() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("eve", grant()),
  )
}

// "old-acme-tx" isnt part of the inputs so it should fail
test seed_must_be_spent() fail {
  let tx = create_tx("acme", grant())
  equity.equity.mint(
    company(),
    CreateGrant {
      seed: OutputReference { transaction_id: "old-acme-tx", output_index: 0 },
    },
    policy,
    tx,
  )
}

// minting anything besides the one seal (e.g. unpaid shares) must fail
test cannot_mint_extra_shares_at_creation() fail {
  let tx = create_tx("acme", grant())
  let name = seal_name(acme_seed)
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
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
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    Transaction { ..tx, outputs: [to_acme] },
  )
}

// the grant box may hold only ADA and the seal (unbounded value)
test cannot_create_with_junk_tokens() fail {
  let tx = create_tx("acme", grant())
  expect [box] = tx.outputs
  let junk_box = Output {
    ..box,
    value: assets.add(box.value, "junk-policy", "junk", 10_000),
  }
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    Transaction { ..tx, outputs: [junk_box] },
  )
}

// nothing can be exercised before the grant exists
test cannot_create_already_exercised() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), exercised: 5 }),
  )
}

// a new grant starts with the employee still employed
test cannot_create_already_departed() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), left_at: Some(0) }),
  )
}

// vesting must end exactly on a step (1250 is not)
test cannot_create_with_partial_steps() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), vesting_end: 1250 }),
  )
}

// vesting must end after it starts
test cannot_create_ending_before_start() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), vesting_end: 0 }),
  )
}

// a step must last some time
test cannot_create_with_zero_period() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), vesting_period: 0 }),
  )
}

// a grant must give at least one option
test cannot_create_without_options() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), total_options: 0 }),
  )
}

// the employee must get time to exercise after leaving
test cannot_create_without_exercise_window() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), exercise_window: 0 }),
  )
}

// the exercise price cannot be negative
test cannot_create_with_negative_price() fail {
  equity.equity.mint(
    company(),
    CreateGrant { seed: acme_seed },
    policy,
    create_tx("acme", Grant { ..grant(), exercise_price: -1 }),
  )
}

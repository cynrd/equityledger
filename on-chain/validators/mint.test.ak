use cardano/transaction.{OutputReference, Transaction}
use equity
use equityledger/fixtures.{acme_seed, company, create_tx, grant, policy}
use equityledger/types.{CreateGrant}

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

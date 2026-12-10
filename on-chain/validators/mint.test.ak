use cardano/assets
use cardano/transaction.{OutputReference, Transaction}
use equity
use equityledger/create.{seal_name}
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

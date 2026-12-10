use cardano/assets
use cardano/transaction.{Input, Output, Transaction}
use equity
use equityledger/fixtures.{company, depart_tx, grant, grant_box, grant_ref}
use equityledger/types.{Depart, Grant}

/// Ana leaves at 1050; the transaction runs between 1000 and 1100.
fn left(at: Int) -> Grant {
  Grant { ..grant(), left_at: Some(at) }
}

fn depart(tx: Transaction, at: Int) -> Bool {
  equity.equity.spend(
    company(),
    Some(grant()),
    Depart { left_at: at },
    grant_ref,
    tx,
  )
}

// --- who may record it, and which date ---

test ana_resigns_now() {
  depart(depart_tx(["ana"], 1000, 1100, grant(), left(1050)), 1050)
}

test acme_dismisses_now() {
  depart(depart_tx(["acme"], 1000, 1100, grant(), left(1050)), 1050)
}

test agreed_past_date_with_both_signatures() {
  depart(depart_tx(["acme", "ana"], 1000, 1100, grant(), left(300)), 300)
}

test acme_alone_cannot_backdate() fail {
  depart(depart_tx(["acme"], 1000, 1100, grant(), left(300)), 300)
}

test ana_alone_cannot_postdate() fail {
  depart(depart_tx(["ana"], 1000, 1100, grant(), left(5000)), 5000)
}

test eve_cannot_record_departure() fail {
  depart(depart_tx(["eve"], 1000, 1100, grant(), left(1050)), 1050)
}

// "now" must be a short window: a range from 0 to far future proves nothing
test acme_alone_cannot_use_a_wide_time_window() fail {
  depart(depart_tx(["acme"], 0, 1_000_000_000, grant(), left(300)), 300)
}

// --- what may change ---

test cannot_depart_twice() fail {
  let tx = depart_tx(["acme", "ana"], 1000, 1100, left(500), left(300))
  equity.equity.spend(
    company(),
    Some(left(500)),
    Depart { left_at: 300 },
    grant_ref,
    tx,
  )
}

test datum_must_record_the_same_date() fail {
  depart(depart_tx(["ana"], 1000, 1100, grant(), left(1060)), 1050)
}

test cannot_change_other_fields() fail {
  let new = Grant { ..left(1050), total_options: 5000 }
  depart(depart_tx(["acme", "ana"], 1000, 1100, grant(), new), 1050)
}

test cannot_take_the_ada() fail {
  let tx = depart_tx(["acme", "ana"], 1000, 1100, grant(), left(1050))
  expect [box] = tx.outputs
  let poorer = Output {
    ..box,
    value: assets.add(box.value, "", "", -1_000_000),
  }
  depart(Transaction { ..tx, outputs: [poorer] }, 1050)
}

// a box at our address without the seal is not a real grant
test fake_grant_box_is_rejected() fail {
  let tx = depart_tx(["acme", "ana"], 1000, 1100, grant(), left(1050))
  expect [input] = tx.inputs
  let unsealed = Output {
    ..grant_box(grant()),
    value: assets.from_lovelace(2_000_000),
  }
  let fake = Input { ..input, output: unsealed }
  depart(
    Transaction {
      ..tx,
      inputs: [fake],
      outputs: [Output { ..grant_box(left(1050)), value: unsealed.value }],
    },
    1050,
  )
}

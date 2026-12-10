use cardano/address.{VerificationKey}
use cardano/assets
use cardano/transaction.{Input, Output, Transaction}
use equity
use equityledger/fixtures.{
  company, depart_tx, employment, grant, left, record_box, record_ref,
}
use equityledger/types.{Depart, Employment, EmploymentDatum, GrantDatum}

/// Ana leaves at 1050; the transaction runs between 1000 and 1100.
fn depart(tx: Transaction, at: Int) -> Bool {
  equity.equity.spend(
    company(),
    Some(EmploymentDatum(employment())),
    Depart { left_at: at },
    record_ref,
    tx,
  )
}

// --- who may record it, and which date ---

test ana_resigns_now() {
  depart(depart_tx(["ana"], 1000, 1100, employment(), left(1050)), 1050)
}

test acme_dismisses_now() {
  depart(depart_tx(["acme"], 1000, 1100, employment(), left(1050)), 1050)
}

test agreed_past_date_with_both_signatures() {
  depart(depart_tx(["acme", "ana"], 1000, 1100, employment(), left(300)), 300)
}

test acme_alone_cannot_backdate() fail {
  depart(depart_tx(["acme"], 1000, 1100, employment(), left(300)), 300)
}

test ana_alone_cannot_postdate() fail {
  depart(depart_tx(["ana"], 1000, 1100, employment(), left(5000)), 5000)
}

test eve_cannot_record_departure() fail {
  depart(depart_tx(["eve"], 1000, 1100, employment(), left(1050)), 1050)
}

// "now" must be a short window: a range from 0 to far future proves nothing
test acme_alone_cannot_use_a_wide_time_window() fail {
  depart(depart_tx(["acme"], 0, 1_000_000_000, employment(), left(300)), 300)
}

// --- what may change ---

test cannot_depart_twice() fail {
  equity.equity.spend(
    company(),
    Some(EmploymentDatum(left(500))),
    Depart { left_at: 300 },
    record_ref,
    depart_tx(["acme", "ana"], 1000, 1100, left(500), left(300)),
  )
}

test datum_must_record_the_same_date() fail {
  depart(depart_tx(["ana"], 1000, 1100, employment(), left(1060)), 1050)
}

test cannot_change_the_employee() fail {
  let new = Employment { ..left(1050), employee: VerificationKey("eve") }
  depart(depart_tx(["acme", "ana"], 1000, 1100, employment(), new), 1050)
}

test cannot_take_the_ada() fail {
  let tx = depart_tx(["acme", "ana"], 1000, 1100, employment(), left(1050))
  expect [box] = tx.outputs
  let poorer = Output {
    ..box,
    value: assets.add(box.value, "", "", -1_000_000),
  }
  depart(Transaction { ..tx, outputs: [poorer] }, 1050)
}

// a box at our address without the seal is not a real record
test fake_record_is_rejected() fail {
  let tx = depart_tx(["acme", "ana"], 1000, 1100, employment(), left(1050))
  expect [input] = tx.inputs
  let unsealed = Output {
    ..record_box(employment()),
    value: assets.from_lovelace(2_000_000),
  }
  depart(
    Transaction {
      ..tx,
      inputs: [Input { ..input, output: unsealed }],
      outputs: [Output { ..record_box(left(1050)), value: unsealed.value }],
    },
    1050,
  )
}

// departures are recorded on the employment record, never on a grant
test depart_cannot_spend_a_grant() fail {
  equity.equity.spend(
    company(),
    Some(GrantDatum(grant())),
    Depart { left_at: 1050 },
    record_ref,
    depart_tx(["acme", "ana"], 1000, 1100, employment(), left(1050)),
  )
}

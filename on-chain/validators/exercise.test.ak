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

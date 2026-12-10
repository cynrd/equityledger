use cardano/address.{Credential}
use cardano/transaction.{OutputReference}

pub type Grant {
  employee: Credential,
  total_options: Int,
  exercise_price: Int,
  vesting_start: Int,
  vesting_period: Int,
  // e.g. every 4 months
  vesting_end: Int,
  exercised: Int,
  left_at: Option<Int>,
  // None -> still employed
  exercise_window: Int,
}

pub type MintAction {
  CreateGrant { seed: OutputReference }
}

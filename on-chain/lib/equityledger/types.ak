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
  MintShares
}

pub type GrantAction {
  /// Record the departure. Both company and employee signing: any agreed date.
  /// Only one of them: the date must be "now" (the transaction's time).
  Depart { left_at: Int }
  /// Buy `quantity` vested options: pay the company, receive SHARE tokens.
  Exercise { quantity: Int }
}

/// Token name of the shares minted on exercise.
pub const share_name: ByteArray = "SHARE"

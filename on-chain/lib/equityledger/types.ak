use cardano/address.{Credential}
use cardano/assets.{AssetName}
use cardano/transaction.{OutputReference}

/// One record per employee, shared by all their grants: when (if ever) they
/// left. Recording the departure once stops the vesting of every grant.
pub type Employment {
  employee: Credential,
  // None -> still employed
  left_at: Option<Int>,
}

pub type Grant {
  employee: Credential,
  /// The seal name of the employee's employment record.
  employment: AssetName,
  total_options: Int,
  exercise_price: Int,
  vesting_start: Int,
  // e.g. every 4 months
  vesting_period: Int,
  vesting_end: Int,
  exercised: Int,
  exercise_window: Int,
}

/// What a box at our address holds: an employment record or a grant.
pub type EquityDatum {
  EmploymentDatum(Employment)
  GrantDatum(Grant)
}

pub type MintAction {
  /// Create an employee's employment record (once per employee).
  CreateEmployment { seed: OutputReference }
  /// Create a grant linked to an existing employment record.
  CreateGrant { seed: OutputReference }
  MintShares
}

pub type SpendAction {
  /// On an employment record: record the departure. Both company and
  /// employee signing: any agreed date. Only one of them: the date must be
  /// "now" (the transaction's time).
  Depart { left_at: Int }
  /// On a grant: buy `quantity` vested options, pay the company, receive
  /// SHARE tokens.
  Exercise { quantity: Int }
}

/// Token name of the shares minted on exercise.
pub const share_name: ByteArray = "SHARE"

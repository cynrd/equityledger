use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use equityledger/types.{Grant}

/// Spend side of an exercise: the grant box being spent.
pub fn validate_exercise(
  company: Credential,
  grant: Grant,
  quantity: Int,
  own_ref: OutputReference,
  self: Transaction,
) -> Bool {
  True
}

/// Mint side of an exercise: the SHARE tokens being created.
pub fn validate_mint_shares(policy_id: PolicyId, self: Transaction) -> Bool {
  True
}

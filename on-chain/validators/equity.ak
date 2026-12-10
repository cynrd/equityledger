use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
use equityledger/create.{validate_create}
use equityledger/types.{CreateGrant, MintAction}

validator equity(company: Credential) {
  mint(action: MintAction, policy_id: PolicyId, self: Transaction) {
    when action is {
      CreateGrant { seed } -> validate_create(company, seed, policy_id, self)
    }
  }

  else(_) {
    fail
  }
}

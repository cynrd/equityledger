use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use equityledger/create.{validate_create}
use equityledger/depart.{validate_depart}
use equityledger/exercise.{validate_exercise, validate_mint_shares}
use equityledger/types.{
  CreateGrant, Depart, Exercise, Grant, GrantAction, MintAction, MintShares,
}

validator equity(company: Credential) {
  mint(action: MintAction, policy_id: PolicyId, self: Transaction) {
    when action is {
      CreateGrant { seed } -> validate_create(company, seed, policy_id, self)
      MintShares -> validate_mint_shares(policy_id, self)
    }
  }

  spend(
    datum: Option<Grant>,
    action: GrantAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(grant) = datum
    when action is {
      Depart { left_at } ->
        validate_depart(company, grant, left_at, own_ref, self)
      Exercise { quantity } ->
        validate_exercise(company, grant, quantity, own_ref, self)
    }
  }

  else(_) {
    fail
  }
}

use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use equityledger/create.{validate_create_employment, validate_create_grant}
use equityledger/depart.{validate_depart}
use equityledger/exercise.{validate_exercise, validate_mint_shares}
use equityledger/types.{
  CreateEmployment, CreateGrant, Depart, EmploymentDatum, EquityDatum, Exercise,
  GrantDatum, MintAction, MintShares, SpendAction,
}

validator equity(company: Credential) {
  mint(action: MintAction, policy_id: PolicyId, self: Transaction) {
    when action is {
      CreateEmployment { seed } ->
        validate_create_employment(company, seed, policy_id, self)
      CreateGrant { seed } ->
        validate_create_grant(company, seed, policy_id, self)
      MintShares -> validate_mint_shares(policy_id, self)
    }
  }

  spend(
    datum: Option<EquityDatum>,
    action: SpendAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(datum) = datum
    when (datum, action) is {
      (EmploymentDatum(record), Depart { left_at }) ->
        validate_depart(company, record, left_at, own_ref, self)
      (GrantDatum(grant), Exercise { quantity }) ->
        validate_exercise(company, grant, quantity, own_ref, self)
      // Depart only on a record, Exercise only on a grant
      _ -> False
    }
  }

  else(_) {
    fail
  }
}

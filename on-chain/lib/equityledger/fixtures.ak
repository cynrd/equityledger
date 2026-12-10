//// Test fixtures: Ana's employment record, her grant, and helpers that build
//// transactions.

use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/address.{Credential, VerificationKey}
use cardano/assets.{AssetName, PolicyId}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Redeemer, Spend,
  Transaction,
}
use equityledger/seal.{seal_name}
use equityledger/types.{
  Employment, EmploymentDatum, EquityDatum, Exercise, Grant, GrantDatum,
  share_name,
}

pub const policy: PolicyId = "equity-script"

/// The wallet box Acme spends to create Ana's grant.
pub const acme_seed: OutputReference =
  OutputReference { transaction_id: "acme-wallet-tx", output_index: 0 }

/// The wallet box Acme spends to create Ana's employment record.
pub const record_seed: OutputReference =
  OutputReference { transaction_id: "acme-wallet-tx", output_index: 1 }

pub fn company() -> Credential {
  VerificationKey("acme")
}

/// Ana, still employed.
pub fn employment() -> Employment {
  Employment { employee: VerificationKey("ana"), left_at: None }
}

/// Ana's employment record after she left at `at`.
pub fn left(at: Int) -> Employment {
  Employment { ..employment(), left_at: Some(at) }
}

pub fn grant() -> Grant {
  Grant {
    employee: VerificationKey("ana"),
    employment: seal_name(record_seed),
    total_options: 1200,
    exercise_price: 2_000_000,
    vesting_start: 0,
    vesting_period: 100,
    vesting_end: 1200,
    exercised: 0,
    exercise_window: 500,
  }
}

/// A box at our address: 2 ADA, the seal `name` and the datum.
pub fn sealed_box(name: AssetName, datum: EquityDatum) -> Output {
  Output {
    address: address.from_script(policy),
    value: assets.add(assets.from_lovelace(2_000_000), policy, name, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

pub const record_ref: OutputReference =
  OutputReference { transaction_id: "record-tx", output_index: 0 }

pub fn record_box(record: Employment) -> Output {
  sealed_box(seal_name(record_seed), EmploymentDatum(record))
}

/// Ana's employment record, as a transaction input or reference input.
pub fn record_input(record: Employment) -> Input {
  Input { output_reference: record_ref, output: record_box(record) }
}

pub const grant_ref: OutputReference =
  OutputReference { transaction_id: "grant-tx", output_index: 0 }

pub fn grant_box(datum: Grant) -> Output {
  sealed_box(seal_name(acme_seed), GrantDatum(datum))
}

fn acme_wallet_input(seed: OutputReference) -> Input {
  Input {
    output_reference: seed,
    output: Output {
      address: address.from_verification_key("acme"),
      value: assets.from_lovelace(10_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }
}

/// Acme creates Ana's employment record, signed by `signer`.
pub fn create_record_tx(
  signer: VerificationKeyHash,
  datum: Employment,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [acme_wallet_input(record_seed)],
    mint: assets.from_asset(policy, seal_name(record_seed), 1),
    outputs: [record_box(datum)],
    extra_signatories: [signer],
  }
}

/// Acme creates a grant for Ana, signed by `signer`, reading her (still
/// employed) employment record.
pub fn create_tx(signer: VerificationKeyHash, datum: Grant) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [acme_wallet_input(acme_seed)],
    reference_inputs: [record_input(employment())],
    mint: assets.from_asset(policy, seal_name(acme_seed), 1),
    outputs: [grant_box(datum)],
    extra_signatories: [signer],
  }
}

/// Spend Ana's employment record `old` and recreate it as `new`, signed by
/// `signers`, valid between `from` and `to`.
pub fn depart_tx(
  signers: List<VerificationKeyHash>,
  from: Int,
  to: Int,
  old: Employment,
  new: Employment,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [record_input(old)],
    outputs: [record_box(new)],
    extra_signatories: signers,
    validity_range: interval.between(from, to),
  }
}

/// Ana left at 250 (200 options vested) and exercises `quantity` options
/// between 300 and 400, inside her window, which ends at 250 + 500 = 750.
/// The transaction reads her employment record, pays Acme quantity x 2 ADA
/// tagged with the grant box it pays for, and mints `quantity` SHARE.
pub fn exercise_tx(quantity: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [Input { output_reference: grant_ref, output: grant_box(grant()) }],
    reference_inputs: [record_input(left(250))],
    outputs: [
      grant_box(Grant { ..grant(), exercised: quantity }),
      Output {
        address: address.from_verification_key("acme"),
        value: assets.from_lovelace(quantity * 2_000_000),
        datum: InlineDatum(grant_ref),
        reference_script: None,
      },
    ],
    mint: assets.from_asset(policy, share_name, quantity),
    extra_signatories: ["ana"],
    validity_range: interval.between(300, 400),
    redeemers: [Pair(Spend(grant_ref), exercise_redeemer(quantity))],
  }
}

fn exercise_redeemer(quantity: Int) -> Redeemer {
  let redeemer: Data = Exercise { quantity }
  redeemer
}

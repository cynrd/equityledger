//// Test fixtures: a standard grant and helpers that build transactions.

use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/address.{Credential, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Redeemer, Spend,
  Transaction,
}
use equityledger/create.{seal_name}
use equityledger/types.{Exercise, Grant, share_name}

pub const policy: PolicyId = "equity-script"

pub const acme_seed: OutputReference =
  OutputReference { transaction_id: "acme-wallet-tx", output_index: 0 }

pub fn company() -> Credential {
  VerificationKey("acme")
}

pub fn grant() -> Grant {
  Grant {
    employee: VerificationKey("ana"),
    total_options: 1200,
    exercise_price: 2_000_000,
    vesting_start: 0,
    vesting_period: 100,
    vesting_end: 1200,
    exercised: 0,
    left_at: None,
    exercise_window: 500,
  }
}

pub fn create_tx(signer: VerificationKeyHash, datum: Grant) -> Transaction {
  let name = seal_name(acme_seed)
  Transaction {
    ..transaction.placeholder,
    inputs: [
      Input {
        output_reference: acme_seed,
        output: Output {
          address: address.from_verification_key("acme"),
          value: assets.from_lovelace(10_000_000),
          datum: NoDatum,
          reference_script: None,
        },
      },
    ],
    mint: assets.from_asset(policy, name, 1),
    outputs: [
      Output {
        address: address.from_script(policy),
        value: assets.add(assets.from_lovelace(2_000_000), policy, name, 1),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    ],
    extra_signatories: [signer],
  }
}

pub const grant_ref: OutputReference =
  OutputReference { transaction_id: "grant-tx", output_index: 0 }

/// Ana's grant box at the script address: 2 ADA, the seal and the datum.
pub fn grant_box(datum: Grant) -> Output {
  Output {
    address: address.from_script(policy),
    value: assets.add(
      assets.from_lovelace(2_000_000),
      policy,
      seal_name(acme_seed),
      1,
    ),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

/// Spend the grant box `old` and recreate it as `new`, signed by `signers`,
/// valid between `from` and `to`.
pub fn depart_tx(
  signers: List<VerificationKeyHash>,
  from: Int,
  to: Int,
  old: Grant,
  new: Grant,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [Input { output_reference: grant_ref, output: grant_box(old) }],
    outputs: [grant_box(new)],
    extra_signatories: signers,
    validity_range: interval.between(from, to),
  }
}

/// Ana's grant after she left at 250: 200 options vested, none exercised.
pub fn departed() -> Grant {
  Grant { ..grant(), left_at: Some(250) }
}

/// Ana exercises `quantity` options between 300 and 400 (inside her window,
/// which ends at 250 + 500 = 750). She pays Acme quantity x 2 ADA, tagged with
/// the grant box it pays for, and receives `quantity` SHARE.
pub fn exercise_tx(quantity: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [
      Input { output_reference: grant_ref, output: grant_box(departed()) },
    ],
    outputs: [
      grant_box(Grant { ..departed(), exercised: quantity }),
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

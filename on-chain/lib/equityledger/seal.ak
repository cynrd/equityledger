//// The seal: one unique token per grant box, proving the box is a real grant.

use aiken/cbor
use aiken/collection/dict
use aiken/crypto
use cardano/assets
use cardano/transaction.{Output, OutputReference}
use equityledger/types.{share_name}

/// The seal's token name: the hash of the seed box spent to create the grant.
/// A box can be spent only once, so the name can never be minted again.
pub fn seal_name(seed: OutputReference) -> ByteArray {
  crypto.blake2b_256(cbor.serialise(seed))
}

/// A real grant box holds exactly one token of our policy: its seal.
/// Our policy also mints SHARE, which anyone holding shares could put in a
/// fake box, so a single SHARE token does not count as a seal.
pub fn is_sealed(box: Output, own_policy: ByteArray) -> Bool {
  when dict.to_pairs(assets.tokens(box.value, own_policy)) is {
    [Pair(name, 1)] -> name != share_name
    _ -> False
  }
}

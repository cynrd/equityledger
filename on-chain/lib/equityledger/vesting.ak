use aiken/math
use contracts_library/vesting/linear
use equityledger/types.{Grant}

pub fn vested(grant: Grant, now: Int) -> Int {
  let until =
    when grant.left_at is {
      None -> now
      Some(left_at) -> math.min(now, left_at)
    }
  let steps_done = ( until - grant.vesting_start ) / grant.vesting_period
  let last_step = grant.vesting_start + steps_done * grant.vesting_period
  linear.vested_quantity(
    grant.total_options,
    grant.vesting_start,
    grant.vesting_end,
    last_step,
  )
}
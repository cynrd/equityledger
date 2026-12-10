use cardano/address.{VerificationKey}
use equityledger/types.{Grant}
use equityledger/vesting.{vested}
use aiken/fuzz
use aiken/math


fn grant() -> Grant {
  Grant {
    employee: VerificationKey("ana"),
    total_options: 1200,
    exercise_price: 2_000_000,
    vesting_start: 0,
    vesting_period: 100, // 100 ms to make arithmetic simple
    vesting_end: 1200,
    exercised: 0,
    left_at: None,
    exercise_window: 500,
  }
}

test one_step_vests_one_twelfth() {
  vested(grant(), 150) == 100
}

// Ana leaves at time 250, two steps in, so 200 vested. Later, at time 1000, she comes to exercise. The answer must still be 200, not 1,000.
test vesting_stops_at_departure() {
  vested(Grant { ..grant(), left_at: Some(250) }, 1000) == 200
}

test prop_between_zero_and_total(now via fuzz.int()) {
  let v = vested(grant(), now)
  v >= 0 && v <= grant().total_options
}

// vesting never goes down
test prop_never_decreases((a, b) via fuzz.both(fuzz.int(), fuzz.int())) {
  let earlier = math.min(a, b)
  let later = math.max(a, b)
  vested(grant(), earlier) <= vested(grant(), later)
}
# Security

How EquityLedger's validator (`on-chain/validators/equity.ak`) handles the known classes of
Cardano smart-contract vulnerabilities. Each "Covered" row names the rule and the test that
proves it. Tests run with `just test-on-chain`.

## What the contract protects

- Only the company creates grants, and each grant box carries a unique **seal** token.
- Vesting follows the grant's schedule, stops at departure, and nobody can change it afterwards.
- Either side can record a departure; a one-sided record must use today's date.
- Only the employee exercises, only after leaving and within the window, never more than vested.
- The company is paid in full, in the same transaction that mints the employee's SHARE tokens.

## Vulnerability checklist

| Vulnerability | Status | How | Tests |
|---|---|---|---|
| Double satisfaction | Covered | one grant box per exercise; the payment names the grant box (`InlineDatum(own_ref)`) | `cannot_exercise_two_grants_at_once`, `payment_must_name_the_grant_box`, `payment_cannot_name_another_grant_box` |
| Missing UTxO authentication | Covered | spends require the seal (`is_sealed`); a SHARE token is not a seal | `fake_record_is_rejected`, `fake_grant_box_cannot_be_exercised`, `a_share_token_is_not_a_seal` |
| Time handling | Covered | one-sided departure: date inside a validity range at most 1 day wide; exercise: range entirely after leaving and entirely before the window closes | `acme_alone_cannot_backdate`, `ana_alone_cannot_postdate`, `acme_alone_cannot_use_a_wide_time_window`, `cannot_exercise_after_the_window`, `cannot_exercise_with_a_range_past_the_window` |
| Token security (minting) | Covered | creation mints exactly one seal; SHARE only during an exercise, exactly the exercised quantity | `cannot_mint_extra_shares_at_creation`, `cannot_mint_more_shares_than_exercised`, `must_mint_all_exercised_shares` |
| Other token name | Covered | the whole token list of our policy is compared, not just one name | `cannot_mint_extra_shares_at_creation`, `cannot_mint_a_seal_with_the_shares` |
| Other redeemer | Covered | the SHARE mint reads the grant box's redeemer and requires `Exercise` | `cannot_mint_shares_in_a_departure` |
| Unbounded value | Covered | grant box holds only ADA + seal at creation; its value never changes afterwards | `cannot_create_with_junk_tokens`, `cannot_take_the_ada`, `grant_box_keeps_its_value` |
| Unbounded datum | Covered | the datum is a fixed record, checked at creation and compared field by field on every spend | `cannot_change_the_employee`, `exercise_cannot_change_other_fields` |
| Arbitrary datum | Covered | the continuing box's datum must equal the old one plus the allowed change | `datum_must_record_the_same_date`, `grant_box_must_count_the_exercise` |
| UTxO contention | Covered by design | one box per grant: employees never compete for the same box | — |
| Cheap spam | Covered | junk boxes sent to the script address have no seal and are ignored | `fake_record_is_rejected` |
| Unbounded inputs | Low risk | validators filter `inputs`/`outputs` once; transaction size bounds them | — |
| Missed input | Covered | exercise allows exactly one input from our script; departure exactly one continuing output | `cannot_exercise_two_grants_at_once` |
| Insufficient staking control | **Known limit** | rules check the payment part of addresses only: whoever builds the transaction can attach their own stake key to the grant box (2 ADA) or to the company's payment output, and collect the staking rewards on that ADA | — |
| Signature domain separation | Not applicable | no off-chain signed messages | — |
| Certificate deregistration | Not applicable | no staking scripts | — |
| Evaluation order | Not applicable | no logic depends on the order handlers run in | — |
| Hash grinding | Not applicable | the seal name hashes a spent UTxO reference, which cannot be chosen freely | — |

## Found during the review

- **A SHARE token could pose as a seal** (10 Dec). `is_sealed` accepted any single token of our
  policy. Since SHARE is minted by the same policy and is fungible, an employee holding one share
  could build a fake grant box (price 0, huge total) and mint shares for free. Fixed: a SHARE token
  never counts as a seal. Test: `a_share_token_is_not_a_seal`.

## Known limits (not fixed in this version)

- Staking control (above).
- Grant boxes have no closing action yet: their 2 ADA stays locked, and unexercised options are not
  returned to the company after the window (planned: reclaim).
- The company could create two employment records for the same person (preventing duplicates on-chain
  needs a registry). The app always reuses the existing record. See `docs/design.md`.
- Pre-release, unaudited ContractsLibrary (beta) dependency.

## Security pass 2: the employment record (design B)

Design B added a box that grants trust for their departure date, so pass 2 attacked that link.

| Attack | Defence | Tests |
|---|---|---|
| Create a grant linked to no record, or to another employee's record | The record must be a reference input, sealed with the name the grant stores, for the same employee | `grant_needs_an_employment_record`, `grant_cannot_link_another_employees_record` |
| Link a grant to an unsealed look-alike record | The record must hold its seal | `grant_cannot_link_an_unsealed_record` |
| Grant options to someone who already left | The record must say "still employed" | `cannot_grant_after_the_employee_left` |
| Exercise while employed by showing a departed colleague's record | The record must carry the exact seal the grant names | `cannot_use_another_employees_record` |
| Exercise with a home-made "I left" box | Unsealed boxes are ignored | `cannot_use_an_unsealed_copy_of_the_record` |
| A grant whose record name is SHARE, matched by a box holding 1 SHARE | SHARE never counts as a seal | `grant_cannot_link_a_share_token`, `a_share_token_is_not_a_record_seal` |
| Exercise with another record of the same employee (e.g. a duplicate saying she left) | Only the record whose seal the grant names counts | `cannot_use_another_record_of_the_same_employee` |
| Record a departure on a grant, or exercise an employment record | Depart works on records only, Exercise on grants only | `depart_cannot_spend_a_grant`, `exercise_cannot_spend_a_record` |
| Keep a second grant vesting after leaving | Every grant reads the same record | `one_departure_covers_every_grant`, `second_grant_stops_vesting_too` |

Each defence above was checked by removing it and confirming that its test fails. That check found two gaps:
- An employee check in Exercise was redundant: creation already links a grant to its own employee's record, and Depart cannot change the employee. Each check hid the other's absence, so it was removed.
- The original SHARE test passed for the wrong reason, so it was rewritten.

## Security pass 3: the off-chain library and the web page (13 Dec)

The contract did not change after pass 2. This pass looked at what the library and the page add on top.

| Question | Answer |
|---|---|
| Can a fake box at the contract address show up as a grant in the page? | No. Anyone can send boxes there, but the page counts only boxes holding a real seal (same rule as `is_sealed`, SHARE never counts) and only grants whose employment record is present (`sealOf`, `buildLedger` in `frontend/src/decode.ts`) |
| A purchase can pay more than the price | Yes, by design: when quantity x price is below the network's minimum ADA for an output (about 1.18 ADA), the payment is raised to that minimum (`purchasePayment`). The contract requires *at least* the price. The page shows the amount before signing |
| Who controls the buying window? | It is stored per grant and checked by the contract. The page writes the company's single policy value into every grant, but the contract does not force grants to agree: a company building its own transaction could give one grant a shorter window. The employee sees each grant's terms on chain. Next version: a contract parameter (`docs/roadmap.md`) |
| Can the page spend more than the user approves? | No. Every transaction is shown by Lace and signed by the user; nothing is sent before that. Cancel stops before sending (`signSubmitConfirm` checks it after signing, before submitting) |
| Stale wallet data | The page builds from boxes read on the chain, not from the wallet's cached list; a stale view makes the node refuse the transaction, with no fee (`docs/design.md`) |
| Provider key in the page | `VITE_DEMETER_API_KEY` is compiled into the JavaScript the browser downloads. Fine for a local demo with a free key; a hosted page must call the provider through a server-side proxy that holds the key |
| Employee names | Never on chain. Read at build time from `frontend/employees.local.json` (git-ignored). A hosted build would include that file in its public JavaScript, so a public site must be built without it (or read names from a backend behind a login) |
| Which wallet to use | Advice for users: buy options from a separate wallet holding only what the purchase needs, not your main savings wallet |

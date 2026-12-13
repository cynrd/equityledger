# Design decisions

## One employment record per employee, shared by all their grants

**The problem.** Startups often give one person several grants (a hiring grant, then a refresh or
promotion grant). In the first version, each grant stored its own departure date (`left_at`). Nothing
on-chain tied an employee's grants together, so a departure had to be recorded once per grant, and the
dates could differ. An employee who resigns can record the departure on one grant and "forget" the other
to keep it vesting. The company could catch it, but only if it remembers to check every grant. A rule
that depends on someone remembering is exactly what EquityLedger is meant to remove.

**Options considered.**

| Option | How | Why not / why |
|---|---|---|
| Keep one date per grant | Record the departure on each grant; the app does it in one click | Still not enforced: anyone building their own transaction can skip a grant |
| One box per employee holding all their grants | A single datum with a list of grants | Every exercise rewrites the whole list; the box grows with every grant; one employee's history in one ever-larger box |
| **One employment record per employee** (chosen) | A sealed box holding `employee` and `left_at`; each grant links to it by the record's seal | One departure, one date, for every grant. Grants stay small and independent |

**How it works.**

- The company creates the employee's **employment record** once: a box at the contract's address with a
  unique seal token and the datum `{ employee, left_at: None }`.
- Each **grant** stores the seal name of that record (`employment`). When a grant is created, the contract
  checks that the record exists (it must be sealed and at our address), belongs to the same employee,
  and that the employee still works there.
- **Departure** updates only the record. The rules for who may sign and which date are unchanged.
- **Exercise** *reads* the record as a **reference input**, without spending it, to learn the departure
  date. The record must carry the exact seal the grant names, so an employee cannot show someone else's
  record or a home-made copy.

**What it costs.** One extra transaction per employee (creating the record), and the exercise transaction
lists one reference input. Reading a box costs no extra signature and doesn't lock it, so several grants
can be exercised in separate transactions against the same record.

**What it does not solve.** The contract cannot stop the company from creating two records for the same
person, because preventing duplicates on-chain needs a registry. The app always reuses the existing record.

## Seals: a unique token in every record and grant box

Anyone can send a box to the contract's address, with any datum. So the contract only trusts boxes that
carry a **seal**: a token of our policy, minted once when the company creates the box, whose name is the
hash of a UTxO spent in that transaction (so it can never be minted twice). Boxes without a seal are
ignored, and a SHARE token does not count as a seal.

## Equal vesting steps

A grant vests the same number of options at every step: the options must divide evenly by the number
of steps (checked at creation; the page checks it too, before sending). The contract then computes
"vested at time t" with the ContractsLibrary linear formula in whole steps, which leaves no rounding to
argue about, and the schedule is easy to explain ("100 every 30 days"). Steps are counted in days, not calendar
months: an on-chain period has a fixed length, so "monthly" steps would drift from calendar dates.

## A purchase is one atomic swap

Buying options (exercising) is a single transaction: the grant box counts the purchase, the company's
address receives the price, and the employee receives the newly minted SHARE tokens. Either all of it
happens or nothing does, so neither side has to go first. The payment output names the grant box it pays
for, so one payment cannot be counted for two grants (double satisfaction).

Every output on Cardano must hold a minimum of ADA, set by the network ((160 + the output's size) x the
`coinsPerUtxoSize` parameter; about 1.18 ADA for the payment output). A purchase cheaper than that pays the
minimum instead (`purchasePayment` in `off-chain/src/equity/transactions.ts`, read from the current
parameters, never hard-coded); the contract requires *at least* the price, so this is allowed, and the
page shows the same amount before signing.

## A departure recorded by one side uses today's date

Either the company or the employee can record a departure alone, but then the date must be "now": the
transaction's validity range must be at most one day wide and contain the date. So neither side can
backdate (cutting vesting short) or postdate (stretching it) on its own. Agreeing on another date needs
both signatures (roadmap).

## One policy for seals and shares

The seals and the SHARE tokens are minted by the same validator, so they share one policy ID, and the
mint rules can check them together: SHARE is minted only in a purchase, exactly the quantity bought; a
seal only when a box is created. One policy ID also makes "is this a real EquityLedger share?" a single
check for anyone.

## Privacy: keys on the chain, names with the company

The chain stores wallet keys, never names, amounts in fiat, or employee data: anyone can check the rules,
nobody learns who works where from the chain alone. The company knows its people, so its page reads
names from a directory it keeps (`frontend/src/directory.ts`). In this version that is a local, git-ignored
file; a database behind the company's login would be another implementation of the same interface. The
company's own key does reveal which grants are its, which is acceptable for its own employees.

## The page trusts the chain, not the wallet

The browser wallet (Lace) refreshes its view of boxes and tokens some time after each block. Building a
purchase from that view right after another one tried to spend a box already spent, and the node refused
it. So the page reads everything from the chain through the provider: the wallet's boxes when building a
transaction, the shares owned, the purchase history, and the check that the shares arrived. The wallet
only gives the address and signs. A stale view fails safely in eUTxO: the transaction is refused before
anything happens, and no fee is charged.

## Dates in UTC

Vesting steps, departures and deadlines are exact moments that must read the same for the employee, the
company and the chain explorer, so the page shows dates and times in UTC. The one moment a person has to
plan around, the last moment to buy, also shows the device's local time.

## The window to buy is company policy

How long someone has to buy after leaving is a company policy, the same for everyone. The page applies
one value, `VITE_EXERCISE_WINDOW_DAYS`, to every grant it creates. The contract still stores the window
in each grant (`exercise_window`), which is harmless while the app always writes the same value, but it
does not enforce that the values agree. The next version makes it a parameter of the contract (or a
Settings box from ContractsLibrary), read by every exercise (docs/roadmap.md).

## No reference script yet

Every transaction that uses the contract carries its compiled code (about 4.4 KB). A reference script
would store it once on the chain and let transactions point to it: smaller transactions and lower fees,
for one extra deployment step and a deposit. It changes no rule, so it waits for a later version
(docs/roadmap.md).

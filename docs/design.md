# Design decisions

## One employment record per employee, shared by all their grants

**The problem.** Startups often give one person several grants (a hiring grant, then a refresh or
promotion grant). In the first version, each grant stored its own departure date (`left_at`). Nothing
on-chain tied an employee's grants together, so a departure had to be recorded once per grant, and the
dates could differ. An employee who resigns can record the departure on one grant and "forget" the other
to keep it vesting. The company could catch it, but only if it remembers to check every grant. A rule
that depends on someone remembering is exactly what EquityLedger is meant to remove.

**Options we considered.**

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

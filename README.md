# EquityLedger

**Startup stock options that vest by rules, not by trust.**

Ana joins a startup and receives a *grant* of 4,800 stock options: the right to buy up to 4,800 of
the company's shares at a fixed price (1 ADA each). The options *vest* gradually, 100 every 30 days, and
only vested options can be bought. After two years she leaves with 2,400 vested. Today she has to trust
the company's spreadsheet about that number, and hope it lets her *exercise* them (buy the shares)
before her deadline.

With EquityLedger the grant lives on Cardano. A contract counts what vested, freezes it the day she
leaves, and lets her buy her shares **on her own** before the deadline: she pays the price and
receives the shares in the same transaction. Nobody approves, nobody updates, nobody can change the terms later.

**Why a blockchain?** The employee does not have to trust the company, and the company does not have to
trust the employee: the rules are enforced by a contract neither of them controls.

## How it works

```mermaid
flowchart LR
  A[Company creates<br/>employment record + grant] --> B[Options vest<br/>step by step]
  B --> C[Departure recorded<br/>vesting stops on every grant]
  C --> D[Employee buys within the window<br/>pays ADA, receives SHARE tokens]
```

- **Employment record**: one per person, holds the departure date. All their grants point to it,
  so one departure stops all of them.
- **Grant**: options, price, vesting schedule (equal steps), window to buy after leaving, how many
  were already bought.
- Each record and grant box carries a unique **seal** token, so fake boxes are ignored.
- **Privacy**: the chain holds wallet keys, never names. The company keeps the names
  (in this version a local file, `frontend/employees.local.json`).

Details: [docs/design.md](docs/design.md)

Ana's page after leaving: what she can still buy, until when, and each grant as a small calculation.

![Ana's view: time left to buy, options she can still buy, shares she owns, and her two grants](docs/images/employee-view.png)

Buying is one transaction she signs alone; the page waits until the shares reach her address and gives her
the transaction ID as proof.

<img src="docs/images/purchase-confirmed.png" width="420" alt="Purchase dialog: four steps done, purchase confirmed, transaction ID with a link to Cardanoscan">

## Try it on preprod

Play both sides with two wallets: a company that grants options, and an employee who leaves and buys
them. Example values are in italics; use any. Each step with screenshots: [guided tour](docs/tour.md).

**Needs:** [just](https://github.com/casey/just), [Aiken](https://aiken-lang.org), Node.js 20+, a free
[Demeter](https://demeter.run) preprod key, and [Lace](https://www.lace.io) (any CIP-30 wallet should
work).

1. `just build`, then `just test` (contract, off-chain, and a local devnet end-to-end run).
2. In Lace (preprod), create two accounts, *Company* and *Employee*, and fund both from the
   [faucet](https://docs.cardano.org/cardano-testnets/tools/faucet) (*20 ADA each*).
3. `cp frontend/.env.example frontend/.env.local`; fill in your Demeter key and the Company address.
4. `just frontend`, open http://localhost:5173.
5. **As Company** (connect Lace with the Company account): create a grant for the Employee address (*1,200 options at 1 ADA, starting 6 months
   ago, a step every 30 days, 12 steps*). Sign two transactions: the employment
   record, then the grant.

6. **As Company:** record the departure. Vesting stops; the employee has 90 days to buy.
7. **As Employee** (switch Lace to the Employee account and reload): buy from the grant (*10 options for 10 ADA*); 10 SHARE tokens arrive in the wallet.

8. **As Company** (switch back): the table shows them as bought.


### Our test run on preprod

Our demo company, Acme, runs on preprod with three employees. Each company gets its own contract
address and policy ID from the same code, computed from its key; Acme's are:

| | |
|---|---|
| Contract address | `addr_test1wqjn3ml372gz2vf8zfdvfa86qrcsuxfftdes246l98z79ugylnpqu` |
| Policy ID (seals and SHARE) | `2538eff1f290253127125ac4f4fa00f10e19295b7305575f29c5e2f1` |

Acme's company view:

![Acme's company view: every grant grouped by employee, a form to create a grant, and one to record a departure](docs/images/company-view.png)

## What the contract guarantees, and what it doesn't

**Guarantees**: only the company creates grants; vesting follows the schedule and stops at departure;
nobody can change a grant's terms; only the employee buys, only after leaving and within the window,
never more than vested; the company is paid in full in the same transaction that mints the shares.

**Does not (yet)**: it does not cap the total option pool; a departure recorded by one side alone uses
today's date (two-signature agreements are on the roadmap). Technical security review, for reviewers,
with the test for every rule: [docs/security.md](docs/security.md).

## Built with

| Tool | Used for | Licence |
|---|---|---|
| [cardano-init](https://github.com/input-output-hk/cardano-init) | project scaffold (first commit), Justfile, devnet end-to-end pattern | Apache-2.0 |
| [ContractsLibrary](https://github.com/input-output-hk/contracts-library-aiken) v0.1.0 | `authorization` (who signed), `vesting/linear` (how many vested) | Apache-2.0 |
| [Aiken](https://aiken-lang.org) stdlib v4, fuzz v3 | contract language, property tests | Apache-2.0 |
| [Mesh](https://meshjs.dev) 2.0 | building transactions, wallet connection | Apache-2.0 |
| [Yaci DevKit](https://github.com/bloxbean/yaci-devkit) | local devnet for end-to-end tests | MIT |
| React 19, Vite 8, Vitest | web page and tests | MIT |

I did not use Upgradability on purpose: a grant's terms must never change after it is made. Settings
and DAO fit later versions (shareholder voting).

## Limits and next steps

Investors setting the option-pool cap, two-signature departures, payment in stablecoins, a company
backend for names and history, shareholder voting: [docs/roadmap.md](docs/roadmap.md).

## Requirements: where they live

| Requirement | Where |
|---|---|
| Contract (Aiken) | [on-chain/validators/equity.ak](on-chain/validators/equity.ak), [on-chain/lib/equityledger/](on-chain/lib/equityledger/) |
| Contract tests | `on-chain/validators/*.test.ak` (`just test-on-chain`) |
| Off-chain library | [off-chain/src/equity/](off-chain/src/equity/) |
| Devnet end-to-end tests | [off-chain/src/equity.integration.test.ts](off-chain/src/equity.integration.test.ts) (`just test`) |
| Frontend | [frontend/](frontend/) (`just frontend`) |
| Environment templates | [.env.example](.env.example), [frontend/.env.example](frontend/.env.example), [off-chain/.env.example](off-chain/.env.example) |
| Preprod deployment | addresses above; seeding script [off-chain/scripts/seed-preprod.ts](off-chain/scripts/seed-preprod.ts) |

## Team

Cynthia Disenfeld ([@cynrd](https://github.com/cynrd))

## Licence

[Apache-2.0](LICENSE). If you reuse the code, keep the [NOTICE](NOTICE).

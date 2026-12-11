# Roadmap: decided for later versions

Decisions taken during the hackathon about what the current version does not do yet, and why.

## Departures

- **Leave agreements in the app (two signatures).** The contract already accepts a departure signed by
  both the company and the employee with any agreed date, and its tests cover it. The web app only offers
  one-sided departures for now. Planned flow: the company fills in the departure and signs it partially in
  its wallet; the app produces a signature request (text or link) the company sends to the employee; the
  employee opens it, sees the agreed date, signs, and submits. No server is needed.
- **One-sided departure with a future date** (notice periods), without letting the employee postdate it.

## Grants and investors

- **Your stake and what it would be worth (next, increment 2).** The company publishes the fully diluted
  share count (all shares plus all options, granted or reserved) in a box it signs, using the
  ContractsLibrary Settings module. The app shows each person their percentage today, and an exit
  calculator: price per share = sale price / fully diluted shares; gain = (price per share - exercise
  price) x vested options + price per share x shares owned. Shown as an upper bound: it ignores
  liquidation preferences, and needs an ADA to USD rate.

- **Option pool cap:** a shared box with the pool size and the options granted so far, so the company cannot
  grant more options than investors agreed to.
- **Company identity in the ContractsLibrary Settings box** instead of a validator parameter, so the
  company key can change (and the company can be a multisig smart wallet of the founders).
- **Cliff before monthly steps** (e.g. 1-year cliff, then monthly), which needs a cliff field.
- **Reclaim:** after the exercise window, unexercised options return to the company and the grant box closes.

## Payments

- **Stablecoins:** pay the exercise price in a dollar-pegged token instead of ADA.
- **Bank payments:** the company co-signs "paid" for an exercise paid outside the chain (recorded on-chain,
  but the company could block it by not signing).

## Shareholders

- Shareholder voting with SHARE tokens, using the ContractsLibrary DAO modules.

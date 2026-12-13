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
  grant more options than investors agreed to. First version: the pool size is a number the company
  publishes, and the app shows how much of the pool is still available. Later: investors set it, e.g.
  a round requires the pool to be x% of the fully diluted shares, created before their money comes in
  (the "option pool shuffle"), and changing it needs their signature.
- **Founders** who vest are already covered: a founder is a person with an employment record and a grant
  (possibly at a near-zero price), and leaves like any employee.
- **Investors buying shares** in a round (shares minted against a payment, no vesting) and **options that can
  be exercised only after an exit** (IPO or sale, declared in a company-published box) need contract changes.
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

## Company policy

- **The window to buy after leaving as a company parameter.** Today each grant stores its own window and
  the app writes the company's single value into every one. Making it a parameter of the contract (or a
  ContractsLibrary Settings box the company controls, copied into each grant at creation so later changes
  never shorten an existing promise) lets the contract itself guarantee one policy for everyone.

## Performance and hosting

- **Purchase history per grant, not company-wide.** Today each grant card reads the whole SHARE mint
  history to learn how many were bought in each of its transactions; that list grows with every
  purchase in the company. Better: read only the grant's own transactions and take the difference of
  its `exercised` total between consecutive grant boxes.
- **A small indexer backend.** A service that follows the chain and keeps, per company, the people,
  grants and purchases with dates, so the page makes one request instead of several. It is also where
  the provider key would live, so a public page does not expose it.
- **Reference script.** Publish the validator once and point transactions to it, instead of carrying
  its code in every transaction (smaller transactions, lower fees).

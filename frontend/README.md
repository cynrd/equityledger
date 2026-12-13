# EquityLedger frontend

A small web page for the two sides of a grant, on Cardano preprod. There are
no tabs: the connected wallet decides what you see.

- **Company wallet** (the one at `VITE_COMPANY_ADDRESS`): all grants, "New grant", "Record a departure".
- **Any other wallet**: only its own grants: what vested, and after leaving, buying options (exercise).

The wallet button connects a browser wallet such as Lace (set it to preprod).
Dark mode by default; the header button switches to light mode.

## Run

```bash
cp frontend/.env.example frontend/.env.local   # then paste your Demeter key
just frontend                                  # http://localhost:5173
```

`just frontend` installs the dependencies on first run and starts the Vite dev
server. Inside `frontend/`: `npm run build` type-checks and builds to `dist/`,
`npm test` runs the unit tests (vesting maths, datum decoding, seal checks).

## Settings (`frontend/.env.local`)

| Variable | What it is |
| --- | --- |
| `VITE_DEMETER_API_KEY` | Demeter key for preprod's Blockfrost-compatible API, used to read the chain. |
| `VITE_COMPANY_ADDRESS` | The company wallet's address. Its key decides who sees the company view, purchases are paid to it, and the contract address is computed from it. |
| `VITE_COMPANY_NAME` | Company name used in sentences. Default "the company". |
| `VITE_EXERCISE_WINDOW_DAYS` | Company policy: days to buy after leaving, written into every new grant. Default 90. |

Vite compiles every `VITE_` variable into the JavaScript sent to the browser,
so anyone using the page can read the key. Use a free-tier key only.

## How it is organised

All chain access goes through `src/chain.ts`, which builds transactions with the
off-chain library (`off-chain/src/equity`); `src/decode.ts` turns the boxes at
the contract address into employment records and grants (only sealed boxes
count, and a grant only with the record it names). Employee names come from
`src/directory.ts` (`employees.local.json`, else the demo `employees.example.json`).

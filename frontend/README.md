# EquityLedger frontend

A small web page for the two sides of a grant, on Cardano preprod. There are
no tabs: the connected wallet decides what you see.

- **Company wallet** (`VITE_COMPANY_KEY_HASH`): all grants, "New grant", "Record a departure".
- **Any other wallet**: only its own grants: what vested, and after leaving, buying options (exercise).

The wallet button connects a browser wallet such as Lace (set it to preprod).
Dark mode by default; the header button switches to light mode.

## Run

```bash
cp frontend/.env.example frontend/.env.local   # then fill in the values
just frontend                                  # http://localhost:5173
```

`just frontend` installs the dependencies on first run and starts the Vite dev
server. Inside `frontend/`: `npm run build` type-checks and builds to `dist/`,
`npm test` runs the unit tests (vesting maths, datum decoding, seal checks).

### Fake data (dev only)

Set `VITE_MOCK_DATA=1` in `.env.local` and run `just frontend`: fake wallets and
grants replace Lace and the chain, and a bar under the header picks whose wallet
is "connected" (an employee who left, one still employed, the company, ...).
`?wallet=ana|bruno|carla|dana|company|companyEmpty` and `?theme=light` in the
URL pick them on load. Production builds ignore the switch.

## Settings (`frontend/.env.local`)

| Variable | What it is |
| --- | --- |
| `VITE_DEMETER_API_KEY` | Demeter key for preprod's Blockfrost-compatible API, used to read the chain. |
| `VITE_GRANTS_ADDRESS` | Address of the equity validator (known after deployment). Unset: "No grants yet". |
| `VITE_COMPANY_KEY_HASH` | Payment key hash of the company wallet, which sees the company view. |
| `VITE_COMPANY_NAME` | Company name used in sentences. Default `Acme`. |
| `VITE_MOCK_DATA` | `1` = fake data in the dev server. |

Vite compiles every `VITE_` variable into the JavaScript sent to the browser,
so anyone using the page can read the key. Use a free-tier key only.

## How it is organised

All chain access goes through `src/chain.ts`; `src/decode.ts` turns the boxes
at the contract address into employment records and grants (only sealed boxes
count, and a grant only with the record it names). Creating a grant, recording
a departure and exercising are not wired to transactions yet and report "Not
available yet".

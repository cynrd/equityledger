// The only module that talks to the chain. The UI calls these functions and
// knows nothing about transactions; the off-chain builders plug in here.

import { BlockfrostProvider, deserializeAddress, TxBuilder, type Cip30WalletApi } from "@meshsdk/core";
import type { MeshCardanoBrowserWallet } from "@meshsdk/react";

// The same transaction builders the off-chain tests and the seed script use.
import * as equity from "../../off-chain/src/equity/index";

import { companyAddress, companyKeyHash, demeterUrl, grantsAddress } from "./config";
import { buildLedger, SHARE_NAME_HEX } from "./decode";
import type { Credential, EmploymentBox, GrantWithRecord, Ledger } from "./types";

/** The wallet connected through the Mesh button, and its name ("lace"). */
export type Wallet = { mesh: MeshCardanoBrowserWallet; name: string; keyHash: string };

/** Where a transaction is: waiting for the wallet's signature, or sent and waiting for a block. */
export type Stage = "signing" | "confirming";

/** A submitted transaction's hash. */
export type TxHash = string;

/**
 * What the "New grant" form collects. `employment` is the employee's existing
 * record, or null when they have none yet: then the transaction must create
 * the record first (design.md: the app always reuses an existing record).
 */
export type CreateGrantInput = {
  employee: Credential;
  employment: EmploymentBox | null;
  total_options: bigint;
  /** Lovelace per option. */
  exercise_price: bigint;
  vesting_start: bigint;
  vesting_period: bigint;
  /** vesting_start + number of steps * vesting_period. */
  vesting_end: bigint;
  exercise_window: bigint;
};

/**
 * "Record a departure": the employee's record. Only one-sided departures, so
 * the date is "now": the transaction sets `left_at` inside its own validity
 * range (at most one day wide, see depart.ak).
 */
export type RecordDepartureInput = { employment: EmploymentBox };

/** "Buy options": the grant (with its record, read as a reference input) and how many. */
export type ExerciseInput = { grant: GrantWithRecord; quantity: bigint };

let provider: BlockfrostProvider | undefined;
const getProvider = () => (provider ??= new BlockfrostProvider(demeterUrl()));

/**
 * The validator is both the spending script and the minting policy, so the
 * seals and SHARE tokens carry the address's script hash as policy id.
 */
export const policyId = (): string => deserializeAddress(grantsAddress()).scriptHash;

/** All genuine employment records and grants. Read-only: no wallet needed. */
export async function loadLedger(): Promise<Ledger> {
  const utxos = await getProvider().fetchAddressUTxOs(grantsAddress());
  return buildLedger(utxos, policyId());
}

/** Mesh's provider also answers any Blockfrost-compatible path. */
type RawGet = { get(path: string): Promise<unknown> };

/**
 * How many SHARE tokens the connected wallet holds, read from the chain (the
 * wallet itself shows new tokens only after its next sync): every address
 * holding SHARE, summed over those whose payment key is the wallet's.
 */
export async function sharesOf(keyHash: string): Promise<bigint> {
  const unit = policyId() + SHARE_NAME_HEX;
  const raw = getProvider() as unknown as RawGet;
  let total = 0n;
  for (let page = 1; ; page++) {
    const holders = (await raw.get(`assets/${unit}/addresses?page=${page}`).catch((e: unknown) => {
      // no SHARE minted yet: the asset is unknown
      if (String(e).includes("404")) return [];
      throw e;
    })) as { address: string; quantity: string }[];
    for (const h of holders) {
      try {
        if (deserializeAddress(h.address).pubKeyHash === keyHash) total += BigInt(h.quantity);
      } catch {
        // not a key address
      }
    }
    if (holders.length < 100) return total;
  }
}

/**
 * SHARE tokens a confirmed transaction put at addresses of the key `keyHash`,
 * read from the chain (not from the wallet, which shows them later).
 */
export async function sharesDelivered(txHash: TxHash, keyHash: string): Promise<bigint> {
  const unit = policyId() + SHARE_NAME_HEX;
  const outputs = await getProvider().fetchUTxOs(txHash);
  return outputs
    .filter((u) => {
      try {
        return deserializeAddress(u.output.address).pubKeyHash === keyHash;
      } catch {
        return false;
      }
    })
    .flatMap((u) => u.output.amount)
    .filter((a) => a.unit === unit)
    .reduce((sum, a) => sum + BigInt(a.quantity), 0n);
}

let perByte: Promise<number> | null = null;

/** The network's coinsPerUtxoSize (min-ADA per byte), read once per page load. */
export function coinsPerUtxoSize(): Promise<number> {
  perByte ??= getProvider()
    .fetchProtocolParameters(Number.NaN)
    .then((p) => p.coinsPerUtxoSize)
    .catch((e: unknown) => {
      perByte = null; // try again next time
      throw e;
    });
  return perByte;
}

/** What buying `quantity` from `grant` pays the company: the same rule the transaction uses. */
export function paymentFor(grant: GrantWithRecord, quantity: bigint, perByteValue: number): bigint {
  return equity.purchasePayment(quantity, grant.box.grant.exercise_price, companyAddress(), grant.box.ref, perByteValue);
}

/** One purchase from a grant: when (block time, POSIX ms), how many, and the proof. */
export type Purchase = { at: bigint; quantity: bigint; txHash: TxHash };

/** All pages of a Blockfrost-compatible list (100 per page). */
async function allPages<T>(path: string): Promise<T[]> {
  const raw = getProvider() as unknown as RawGet;
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const items = (await raw.get(`${path}${sep}page=${page}`).catch((e: unknown) => {
      if (String(e).includes("404")) return [];
      throw e;
    })) as T[];
    out.push(...items);
    if (items.length < 100) return out;
  }
}

/**
 * The purchases from the grant whose seal is `grantSeal`, oldest first. The
 * grant box holds only the total bought; the dates are in the chain's history:
 * every purchase moves the grant's seal and mints SHARE in the same
 * transaction, so the transactions that did both are the purchases.
 */
export async function purchasesOf(grantSeal: string): Promise<Purchase[]> {
  const [moves, mints] = await Promise.all([
    allPages<{ tx_hash: string; block_time: number }>(`assets/${policyId()}${grantSeal}/transactions?order=asc`),
    allPages<{ tx_hash: string; action: string; amount: string }>(`assets/${policyId()}${SHARE_NAME_HEX}/history`),
  ]);
  const minted = new Map(mints.filter((m) => m.action === "minted").map((m) => [m.tx_hash, BigInt(m.amount)]));
  return moves
    .filter((t) => minted.has(t.tx_hash))
    .map((t) => ({ at: BigInt(t.block_time) * 1000n, quantity: minted.get(t.tx_hash)!, txHash: t.tx_hash }));
}

// ---- transactions -------------------------------------------------------

const NETWORK_ID = 0; // preprod

/**
 * The wallet's standard browser connection (CIP-30), which Mesh's builder
 * reads UTxOs from and asks to sign. The wallet is already connected, so
 * this does not show a new permission prompt.
 */
async function cip30(wallet: Wallet): Promise<Cip30WalletApi> {
  const extension = (window as { cardano?: Record<string, { enable(): Promise<Cip30WalletApi> }> }).cardano?.[
    wallet.name
  ];
  if (!extension) throw new Error(`The wallet "${wallet.name}" is not available in this browser.`);
  return extension.enable();
}

/**
 * The wallet as the transaction builder sees it: Lace gives the address and
 * signs, but the wallet's boxes are read from the chain at that address (this
 * object has no getUtxos, so Mesh reads them through the provider). Lace's own
 * list of boxes can lag a block behind, and a transaction built from it would
 * spend a box an earlier transaction already spent (the node refuses it with
 * BadInputsUTxO).
 */
async function payer(wallet: Wallet) {
  const api = await cip30(wallet);
  return {
    getChangeAddress: () => api.getChangeAddress(),
    getNetworkId: () => api.getNetworkId(),
    signTxWitnesses: (tx: string) => api.signTx(tx, true),
  };
}

const newBuilder = () => new TxBuilder({ network: "preprod", provider: getProvider() });

/** The company's key hash: the contract's parameter, so each company has its own contract. */
function company(): string {
  const key = companyKeyHash();
  if (!key) throw new Error("VITE_COMPANY_ADDRESS is not set: see frontend/README.md");
  return key;
}

/** Wait until the chain has the transaction (a block takes about 20 s on preprod). */
async function confirmed(txHash: string, timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await getProvider().fetchUTxOs(txHash)).length > 0) return;
    } catch {
      // not indexed yet
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Sent, but not confirmed after 3 minutes. Transaction: ${txHash}`);
}

/** Thrown when the user cancels before the transaction was sent. */
export class Cancelled extends Error {
  constructor() {
    super("Cancelled: nothing was sent.");
  }
}

/** Lace asks the user to approve; then the transaction is submitted and awaited. */
async function signSubmitConfirm(
  built: Awaited<ReturnType<typeof equity.exercise>>,
  onStage?: (stage: Stage) => void,
  signal?: AbortSignal,
): Promise<TxHash> {
  if (signal?.aborted) throw new Cancelled();
  onStage?.("signing");
  await built.sign();
  // the last moment to stop: after this the transaction is on its way
  if (signal?.aborted) throw new Cancelled();
  await built.submit();
  onStage?.("confirming");
  await confirmed(built.txHash);
  return built.txHash;
}

/**
 * "New grant", signed by the company. An employee without a record first gets
 * one (a separate transaction, so Lace asks twice); every later grant reuses it.
 */
/**
 * A grant for a new person takes two transactions: the employment record
 * first, then the grant, which the contract checks against that record (a
 * transaction can only read boxes already on chain). `onPart` says which one
 * is running; when the second fails, the record stays and a retry creates only
 * the grant.
 */
export async function createGrant(
  wallet: Wallet,
  input: CreateGrantInput,
  onStage?: (stage: Stage) => void,
  signal?: AbortSignal,
  onPart?: (part: "record" | "grant") => void,
): Promise<TxHash> {
  const api = await payer(wallet);
  let seal = input.employment?.seal;
  const newPerson = seal === undefined;
  if (seal === undefined) {
    onPart?.("record");
    const record = await equity.createEmployment(newBuilder(), api, company(), input.employee.hash, NETWORK_ID);
    const recordTx = await signSubmitConfirm(record, onStage, signal);
    const outputs = await getProvider().fetchUTxOs(recordTx);
    const unit = outputs.flatMap((u) => u.output.amount).find((a) => a.unit.startsWith(policyId()))?.unit;
    if (!unit) throw new Error(`The new record was not found in transaction ${recordTx}`);
    seal = unit.slice(policyId().length);
    onPart?.("grant");
  }
  try {
    return await createGrantOnly(api, input, seal, onStage, signal);
  } catch (e) {
    if (!newPerson || e instanceof Cancelled) throw e;
    throw new Error("The employment record was created, but the grant was not. Submit again: it will only create the grant.", { cause: e });
  }
}

async function createGrantOnly(
  api: Awaited<ReturnType<typeof payer>>,
  input: CreateGrantInput,
  seal: string,
  onStage?: (stage: Stage) => void,
  signal?: AbortSignal,
): Promise<TxHash> {
  const grant = await equity.createGrant(
    newBuilder(),
    api,
    company(),
    {
      employeeKeyHash: input.employee.hash,
      employmentSeal: seal,
      totalOptions: input.total_options,
      exercisePrice: input.exercise_price,
      vestingStart: input.vesting_start,
      vestingPeriod: input.vesting_period,
      vestingEnd: input.vesting_end,
      exerciseWindow: input.exercise_window,
    },
    NETWORK_ID,
  );
  return signSubmitConfirm(grant, onStage, signal);
}

/** "Record a departure", dated now, signed by whoever is connected (company or employee). */
export async function recordDeparture(
  wallet: Wallet,
  input: RecordDepartureInput,
  onStage?: (stage: Stage) => void,
  signal?: AbortSignal,
): Promise<TxHash> {
  const built = await equity.recordDeparture(
    newBuilder(),
    await payer(wallet),
    company(),
    wallet.keyHash,
    input.employment.employment.employee.hash,
    input.employment.seal,
    NETWORK_ID,
  );
  return signSubmitConfirm(built, onStage, signal);
}

/** "Buy options": the employee pays the company and receives SHARE tokens. */
export async function exercise(
  wallet: Wallet,
  input: ExerciseInput,
  onStage?: (stage: Stage) => void,
  signal?: AbortSignal,
): Promise<TxHash> {
  const built = await equity.exercise(
    newBuilder(),
    await payer(wallet),
    company(),
    companyAddress(),
    input.grant.box.seal,
    input.quantity,
    NETWORK_ID,
  );
  return signSubmitConfirm(built, onStage, signal);
}

// TypeScript mirror of the on-chain types in on-chain/lib/equityledger/types.ak.
// Aiken `Int` is unbounded, so every Int field is a bigint here.

/** Aiken `cardano/address.Credential`. */
export type Credential =
  | { kind: "VerificationKey"; hash: string }
  | { kind: "Script"; hash: string };

/** One record per employee, shared by all their grants. Times are POSIX ms. */
export type Employment = {
  employee: Credential;
  /** null while the employee still works there (Aiken `None`). */
  left_at: bigint | null;
};

/** The datum of one grant box. Times are POSIX milliseconds. */
export type Grant = {
  employee: Credential;
  /** Seal (token) name, hex, of the employee's employment record. */
  employment: string;
  total_options: bigint;
  /** Lovelace per option. */
  exercise_price: bigint;
  vesting_start: bigint;
  /** Length of one vesting step. */
  vesting_period: bigint;
  vesting_end: bigint;
  exercised: bigint;
  /** How long after the departure the employee may exercise. */
  exercise_window: bigint;
};

/** Aiken `EquityDatum`: what a box at the contract address holds. */
export type EquityDatum =
  | { kind: "Employment"; employment: Employment }
  | { kind: "Grant"; grant: Grant };

/** Aiken `cardano/transaction.OutputReference`: one UTxO. */
export type OutputReference = { txHash: string; outputIndex: number };

/** Redeemer for spending a box at the contract address. */
export type SpendAction =
  | { kind: "Depart"; left_at: bigint }
  | { kind: "Exercise"; quantity: bigint };

/** Redeemer for the equity minting policy. */
export type MintAction =
  | { kind: "CreateEmployment"; seed: OutputReference }
  | { kind: "CreateGrant"; seed: OutputReference }
  | { kind: "MintShares" };

/** An employment record as found on chain. `seal` is its seal token name (hex). */
export type EmploymentBox = { ref: OutputReference; seal: string; employment: Employment };

/** A grant as found on chain. `seal` is its own seal token name (hex). */
export type GrantBox = { ref: OutputReference; seal: string; grant: Grant };

/** A grant together with the employment record it points to. */
export type GrantWithRecord = { box: GrantBox; record: EmploymentBox };

/** Everything at the contract address that is genuine (sealed). */
export type Ledger = { employments: EmploymentBox[]; grants: GrantWithRecord[] };

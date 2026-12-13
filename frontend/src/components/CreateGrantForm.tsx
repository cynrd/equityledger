import { useState, type FormEvent } from "react";

import { createGrant, type CreateGrantInput } from "../chain";
import { companyName, exerciseWindowDays } from "../config";
import { keyHashOf } from "../decode";
import type { Ledger } from "../types";
import {
  adaToLovelace,
  dateToMs,
  formatDate,
  formatInt,
  formatPeriod,
  MS_PER_DAY,
  plural,
  positiveInt,
  walletToKeyHash,
} from "../units";
import { useTxAction } from "../useTxAction";
import { MAX_STEPS, vestingSteps } from "../vesting";
import { directory } from "../directory";
import { TxDialog } from "./TxDialog";

/** Step lengths offered, in days (fixed lengths: see formatPeriod). */
const STEP_DAYS = [30, 90, 120] as const;

type Fields = {
  employee: string;
  options: string;
  price: string;
  start: string;
  days: string;
  steps: string;
};

const EMPTY: Fields = { employee: "", options: "", price: "", start: "", days: "30", steps: "" };

/**
 * The contract accepts only equal steps: the options must divide evenly by
 * the number of steps. A message with the nearest totals that do, or null.
 */
function unevenSteps(options: string, steps: string): string | null {
  let total, n;
  try {
    total = positiveInt(options, "Options");
    n = positiveInt(steps, "Number of steps");
  } catch {
    return null; // not filled in yet: the other checks speak then
  }
  if (total % n === 0n) return null;
  const lower = total - (total % n);
  const higher = lower + n;
  const tries = [lower, higher].filter((t) => t > 0n).map((t) => `${formatInt(t)} (${formatInt(t / n)} per step)`);
  return `${formatInt(total)} options cannot be split into ${formatInt(n)} equal steps. Try ${tries.join(" or ")}.`;
}

/** The schedule part of the form, or null while it is incomplete. */
function readSchedule(f: Fields) {
  const total_options = positiveInt(f.options, "Options");
  const vesting_start = dateToMs(f.start, "Vesting starts");
  const vesting_period = positiveInt(f.days, "A step every") * MS_PER_DAY;
  const steps = positiveInt(f.steps, "Number of steps");
  const uneven = unevenSteps(f.options, f.steps);
  if (uneven) throw new Error(uneven);
  return { total_options, vesting_start, vesting_period, vesting_end: vesting_start + steps * vesting_period };
}

function readInput(f: Fields, ledger: Ledger): CreateGrantInput {
  const hash = walletToKeyHash(f.employee, "Employee wallet ID");
  const schedule = readSchedule(f);
  const exercise_price = adaToLovelace(f.price, "Price per option");
  // company policy, the same for every grant
  const exercise_window = exerciseWindowDays() * MS_PER_DAY;
  const employment = ledger.employments.find((r) => keyHashOf(r.employment.employee) === hash) ?? null;
  if (employment && employment.employment.left_at !== null) {
    throw new Error(`This person has left ${companyName()}, so they cannot get a new grant.`);
  }
  return { employee: { kind: "VerificationKey", hash }, employment, exercise_price, exercise_window, ...schedule };
}

/** "100 options vest every 30 days until 26 Nov 2027." */
function scheduleSentence(f: Fields): string | null {
  let s;
  try {
    s = readSchedule(f);
  } catch {
    return null;
  }
  if ((s.vesting_end - s.vesting_start) / s.vesting_period > BigInt(MAX_STEPS)) return null;
  const amounts = vestingSteps({ ...s, employee: { kind: "VerificationKey", hash: "" }, employment: "", exercise_price: 0n, exercised: 0n, exercise_window: 0n })
    .map((step) => step.amount);
  const min = amounts.reduce((a, b) => (b < a ? b : a));
  const max = amounts.reduce((a, b) => (b > a ? b : a));
  const each = min === max ? formatInt(min) : `${formatInt(min)} to ${formatInt(max)}`;
  return `${each} options vest every ${formatPeriod(s.vesting_period)} until ${formatDate(s.vesting_end)}.`;
}

export function CreateGrantForm({ ledger, onDone }: { ledger: Ledger; onDone: () => void }) {
  const [f, setF] = useState<Fields>(EMPTY);
  // once the grant is confirmed, empty the form, so a second click cannot repeat it
  // (a failed grant keeps the values, to retry)
  const { status, lastStage, submit, close, cancel, cancellable, busy } = useTxAction(() => {
    setF(EMPTY);
    onDone();
  });
  const set = (name: keyof Fields) => (e: { target: { value: string } }) => setF({ ...f, [name]: e.target.value });
  const sentence = scheduleSentence(f);

  // the name, when the pasted wallet is in the company's directory
  const who = (() => {
    try {
      return directory.nameOf(walletToKeyHash(f.employee, "wallet"));
    } catch {
      return null;
    }
  })();

  const uneven = unevenSteps(f.options, f.steps);
  // shown as soon as options and steps divide evenly, before the rest is filled in
  const perStep = (() => {
    try {
      const n = positiveInt(f.steps, "steps");
      return `${formatInt(positiveInt(f.options, "options") / n)} options vest at each of the ${formatInt(n)} steps.`;
    } catch {
      return null;
    }
  })();

  // a person with no employment record yet needs two transactions
  const isNew = (() => {
    try {
      const hash = walletToKeyHash(f.employee, "wallet");
      return !ledger.employments.some((r) => keyHashOf(r.employment.employee) === hash);
    } catch {
      return false;
    }
  })();
  const [part, setPart] = useState<"record" | "grant" | null>(null);
  const title =
    part === "record" ? "Step 1 of 2: creating the employment record" : part === "grant" ? "Step 2 of 2: creating the grant" : "Creating a grant";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPart(null);
    submit(
      async (connectedWallet, onStage, signal) => {
        const input = readInput(f, ledger);
        return createGrant(connectedWallet(), input, onStage, signal, (p) => {
          setPart(p);
          // the record is on chain now: reload, so a retry finds it and only creates the grant
          if (p === "grant") {
            onDone();
            onStage("preparing");
          }
        });
      },
      { title: "Grant created", message: `The grant ${who ? `for ${who} ` : ""}is on chain. The employee sees it when they connect their wallet.` },
    );
  }

  return (
    <form className="card panel" onSubmit={onSubmit}>
      <h2>New grant</h2>
      <label className="field">
        <span>Employee wallet ID</span>
        <input required value={f.employee} onChange={set("employee")} placeholder="addr_test1..." spellCheck={false} autoComplete="off" />
        {who && <span className="muted">{who}</span>}
      </label>
      <div className="form-grid">
        <label className="field">
          <span>Options</span>
          <input required inputMode="numeric" value={f.options} onChange={set("options")} />
        </label>
        <label className="field">
          <span>Price per option (ADA)</span>
          <input required inputMode="decimal" value={f.price} onChange={set("price")} />
        </label>
        <label className="field">
          <span>Vesting starts</span>
          <input required type="date" value={f.start} onChange={set("start")} />
        </label>
        <label className="field">
          <span>A step every</span>
          <select value={f.days} onChange={set("days")}>
            {STEP_DAYS.map((d) => (
              <option key={d} value={d}>{d} days</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Number of steps</span>
          <input required inputMode="numeric" value={f.steps} onChange={set("steps")} />
        </label>
      </div>
      {uneven ? (
        <p className="form-error" aria-live="polite">{uneven}</p>
      ) : sentence ? (
        <p className="form-ok" aria-live="polite">{sentence}</p>
      ) : (
        perStep && <p className="form-ok" aria-live="polite">{perStep}</p>
      )}
      <p className="muted">
        After leaving, employees have {plural(exerciseWindowDays(), "day")} to buy their vested options ({companyName()} policy, the same for every grant).
      </p>
      {isNew && (
        <p className="muted">
          {who ?? "This person"} is new: this takes two transactions (the employment record, then the grant). Lace will ask you to approve twice.
        </p>
      )}
      <button type="submit" className="primary" disabled={busy || uneven !== null}>Create grant</button>
      <TxDialog title={title} status={status} lastStage={lastStage} onClose={close} onCancel={cancel} cancellable={cancellable} />
    </form>
  );
}

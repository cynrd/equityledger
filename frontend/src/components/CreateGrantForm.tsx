import { useState, type FormEvent } from "react";

import { createGrant, type CreateGrantInput } from "../chain";
import { companyName } from "../config";
import { keyHashOf } from "../decode";
import type { Ledger } from "../types";
import {
  adaToLovelace,
  dateToMs,
  formatDate,
  formatInt,
  formatPeriod,
  MS_PER_DAY,
  MS_PER_MONTH,
  positiveInt,
  walletToKeyHash,
} from "../units";
import { useTxAction } from "../useTxAction";
import { MAX_STEPS, vestingSteps } from "../vesting";
import { TxDialog } from "./TxDialog";

const STEP_MONTHS = [1, 3, 4] as const;

type Fields = {
  employee: string;
  options: string;
  price: string;
  start: string;
  months: string;
  steps: string;
  window: string;
};

const EMPTY: Fields = { employee: "", options: "", price: "", start: "", months: "4", steps: "", window: "" };

/** The schedule part of the form, or null while it is incomplete. */
function readSchedule(f: Fields) {
  const total_options = positiveInt(f.options, "Options");
  const vesting_start = dateToMs(f.start, "Vesting starts");
  const vesting_period = positiveInt(f.months, "A step every") * MS_PER_MONTH;
  const steps = positiveInt(f.steps, "Number of steps");
  return { total_options, vesting_start, vesting_period, vesting_end: vesting_start + steps * vesting_period };
}

function readInput(f: Fields, ledger: Ledger): CreateGrantInput {
  const hash = walletToKeyHash(f.employee, "Employee wallet ID");
  const schedule = readSchedule(f);
  const exercise_price = adaToLovelace(f.price, "Price per option");
  const exercise_window = positiveInt(f.window, "Days to buy after leaving") * MS_PER_DAY;
  const employment = ledger.employments.find((r) => keyHashOf(r.employment.employee) === hash) ?? null;
  if (employment && employment.employment.left_at !== null) {
    throw new Error(`This person has left ${companyName()}, so they cannot get a new grant.`);
  }
  return { employee: { kind: "VerificationKey", hash }, employment, exercise_price, exercise_window, ...schedule };
}

/** "100 options vest every 4 months until 1 Jan 2031." */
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
  const { status, lastStage, submit, close, cancel, cancellable, busy } = useTxAction(onDone);
  const [f, setF] = useState<Fields>(EMPTY);
  const set = (name: keyof Fields) => (e: { target: { value: string } }) => setF({ ...f, [name]: e.target.value });
  const sentence = scheduleSentence(f);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(
      async (connectedWallet, onStage, signal) => {
        const input = readInput(f, ledger);
        return createGrant(connectedWallet(), input, onStage, signal);
      },
      { title: "Grant created", message: "The grant is on chain. The employee sees it when they connect their wallet." },
    );
  }

  return (
    <form className="card panel" onSubmit={onSubmit}>
      <h2>New grant</h2>
      <label className="field">
        <span>Employee wallet ID</span>
        <input required value={f.employee} onChange={set("employee")} placeholder="addr_test1..." spellCheck={false} autoComplete="off" />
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
          <select value={f.months} onChange={set("months")}>
            {STEP_MONTHS.map((m) => (
              <option key={m} value={m}>{m} {m === 1 ? "month" : "months"}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Number of steps</span>
          <input required inputMode="numeric" value={f.steps} onChange={set("steps")} />
        </label>
        <label className="field">
          <span>Days to buy after leaving</span>
          <input required inputMode="numeric" value={f.window} onChange={set("window")} />
        </label>
      </div>
      {sentence && <p className="muted" aria-live="polite">{sentence}</p>}
      <button type="submit" className="primary" disabled={busy}>Create grant</button>
      <TxDialog title="Creating a grant" status={status} lastStage={lastStage} onClose={close} onCancel={cancel} cancellable={cancellable} />
    </form>
  );
}

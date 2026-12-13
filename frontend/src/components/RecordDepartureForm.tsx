import { useState, type FormEvent } from "react";

import { recordDeparture } from "../chain";
import type { Ledger } from "../types";
import { formatDate } from "../units";
import { useTxAction } from "../useTxAction";
import { personText } from "./Person";
import { TxDialog } from "./TxDialog";

/**
 * Record a departure on an employee's employment record. Only the company
 * signs, so the last day is today (two-signature leave agreements with another
 * date are in docs/roadmap.md).
 */
export function RecordDepartureForm({ ledger, now, onDone }: { ledger: Ledger; now: bigint; onDone: () => void }) {
  const { status, lastStage, submit, close, cancel, cancellable, busy } = useTxAction(onDone);
  const employed = ledger.employments.filter((r) => r.employment.left_at === null);
  const [picked, setPicked] = useState("");
  const record = employed.find((r) => r.seal === picked) ?? employed[0];

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    const who = personText(record.employment.employee.hash);
    submit((connectedWallet, onStage, signal) => recordDeparture(connectedWallet(), { employment: record }, onStage, signal), {
      title: "Departure recorded",
      message: `${who} left today. Their vesting has stopped on every grant, and their buying window has started.`,
    });
  }

  return (
    <form className="card panel" onSubmit={onSubmit}>
      <h2>Record a departure</h2>
      {employed.length === 0 ? (
        <p className="muted">Nobody to record: no one with an employment record still works here.</p>
      ) : (
        <>
          <label className="field">
            <span>Employee</span>
            <select value={record?.seal} onChange={(e) => setPicked(e.target.value)}>
              {employed.map((r) => (
                <option key={r.seal} value={r.seal}>{personText(r.employment.employee.hash)}</option>
              ))}
            </select>
          </label>
          <p>Last day of work: <strong>today, {formatDate(now)}</strong></p>
          <button type="submit" className="secondary" disabled={busy}>Record departure</button>
        </>
      )}
      {/* outside the list: after the last employee leaves, the list empties but the confirmation stays */}
      <TxDialog title="Recording a departure" status={status} lastStage={lastStage} onClose={close} onCancel={cancel} cancellable={cancellable} />
    </form>
  );
}

import { useState, type FormEvent } from "react";

import { recordDeparture } from "../chain";
import type { Ledger } from "../types";
import { formatDate, shortHash } from "../units";
import { useTxAction } from "../useTxAction";
import { TxStatusLine } from "./TxStatusLine";

/**
 * Record a departure on an employee's employment record. Only the company
 * signs, so the last day is today (two-signature leave agreements with another
 * date are in docs/roadmap.md).
 */
export function RecordDepartureForm({ ledger, now, onDone }: { ledger: Ledger; now: bigint; onDone: () => void }) {
  const { status, submit } = useTxAction(onDone);
  const employed = ledger.employments.filter((r) => r.employment.left_at === null);
  const [picked, setPicked] = useState("");
  const record = employed.find((r) => r.seal === picked) ?? employed[0];

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    submit(async (connectedWallet) => recordDeparture(connectedWallet(), { employment: record }));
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
                <option key={r.seal} value={r.seal}>{shortHash(r.employment.employee.hash)}</option>
              ))}
            </select>
          </label>
          <p>Last day of work: <strong>today, {formatDate(now)}</strong></p>
          <button type="submit" className="secondary" disabled={status.kind === "pending"}>Record departure</button>
          <TxStatusLine status={status} />
        </>
      )}
    </form>
  );
}

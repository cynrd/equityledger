import { companyName } from "../config";
import type { Ledger } from "../types";
import { CreateGrantForm } from "./CreateGrantForm";
import { GrantsTable } from "./GrantsTable";
import { RecordDepartureForm } from "./RecordDepartureForm";
import { EmptyState } from "./ui";

export function CompanyView({ ledger, now, reload }: { ledger: Ledger; now: bigint; reload: () => void }) {
  return (
    <section className="view">
      <h1>{companyName()} option grants</h1>
      {ledger.grants.length === 0
        ? <EmptyState title="No grants yet">Grants you create below will show up here.</EmptyState>
        : <GrantsTable grants={ledger.grants} now={now} />}
      <div className="forms">
        <CreateGrantForm ledger={ledger} onDone={reload} />
        <RecordDepartureForm ledger={ledger} now={now} onDone={reload} />
      </div>
    </section>
  );
}

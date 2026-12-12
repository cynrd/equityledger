import type { GrantWithRecord } from "../types";
import { daysUntil, formatInt, plural, shortHash } from "../units";
import { vested, windowCloses } from "../vesting";

/** "Employed · vesting" / "Left · N days to buy" / "Left · window closed". */
function Status({ grant, now }: { grant: GrantWithRecord; now: bigint }) {
  const leftAt = grant.record.employment.left_at;
  if (leftAt === null || leftAt > now) return <span className="chip ok">Employed · vesting</span>;
  const closes = windowCloses(grant.box.grant, leftAt);
  if (now < closes) return <span className="chip warn">Left · {plural(daysUntil(now, closes), "day")} to buy</span>;
  return <span className="chip">Left · window closed</span>;
}

export function GrantsTable({ grants, now }: { grants: GrantWithRecord[]; now: bigint }) {
  return (
    <div className="table-scroll">
      <table className="grants">
        <thead>
          <tr>
            <th scope="col">Employee</th>
            <th scope="col">Options</th>
            <th scope="col">Vested</th>
            <th scope="col">Bought</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {grants.map((g) => {
            const { grant } = g.box;
            return (
              <tr key={g.box.seal}>
                <th scope="row" title={grant.employee.hash}><code>{shortHash(grant.employee.hash)}</code></th>
                <td>{formatInt(grant.total_options)}</td>
                <td>{formatInt(vested(grant, g.record.employment.left_at, now))}</td>
                <td>{formatInt(grant.exercised)}</td>
                <td><Status grant={g} now={now} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

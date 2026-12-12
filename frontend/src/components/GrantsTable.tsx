import type { GrantWithRecord } from "../types";
import { directory } from "../directory";
import { daysUntil, formatDate, formatInt, plural } from "../units";
import { vested, windowCloses } from "../vesting";
import { Person } from "./Person";

/** "Employed · vesting" / "Left · N days to buy" / "Left · window closed". */
function Status({ grant, now }: { grant: GrantWithRecord; now: bigint }) {
  const leftAt = grant.record.employment.left_at;
  if (leftAt === null || leftAt > now) return <span className="chip ok">Employed · vesting</span>;
  const closes = windowCloses(grant.box.grant, leftAt);
  if (now < closes) return <span className="chip warn">Left · {plural(daysUntil(now, closes), "day")} to buy</span>;
  return <span className="chip">Left · window closed</span>;
}

/** "Dec 2024". */
const monthYear = (ms: bigint) => formatDate(ms).split(" ").slice(1).join(" ");

/** Every grant, one group of rows per person (they share one employment record, so one status). */
export function GrantsTable({ grants, now }: { grants: GrantWithRecord[]; now: bigint }) {
  const people = new Map<string, GrantWithRecord[]>();
  for (const g of grants) people.set(g.record.seal, [...(people.get(g.record.seal) ?? []), g]);
  const groups = [...people.values()]
    .map((list) =>
      [...list].sort((a, b) => (a.box.grant.vesting_start < b.box.grant.vesting_start ? -1 : a.box.grant.vesting_start > b.box.grant.vesting_start ? 1 : 0)),
    )
    // by name; people without one go last, by key
    .sort((a, b) => {
      const [ka, kb] = [a[0].box.grant.employee.hash, b[0].box.grant.employee.hash];
      const [na, nb] = [directory.nameOf(ka), directory.nameOf(kb)];
      if (na !== null && nb !== null) return na.localeCompare(nb);
      if (na !== null) return -1;
      if (nb !== null) return 1;
      return ka.localeCompare(kb);
    });

  return (
    <div className="table-scroll">
      <table className="grants">
        <thead>
          <tr>
            <th scope="col">Employee</th>
            <th scope="col">Grant from</th>
            <th scope="col">Options</th>
            <th scope="col">Vested</th>
            <th scope="col">Bought</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        {groups.map((list) => (
          <tbody key={list[0].record.seal} className="person-group">
            {list.map((g, i) => {
              const { grant } = g.box;
              return (
                <tr key={g.box.seal}>
                  {i === 0 && (
                    <th scope="rowgroup" rowSpan={list.length}>
                      <Person keyHash={grant.employee.hash} />
                    </th>
                  )}
                  <td>{monthYear(grant.vesting_start)}</td>
                  <td>{formatInt(grant.total_options)}</td>
                  <td>{formatInt(vested(grant, g.record.employment.left_at, now))}</td>
                  <td>{formatInt(grant.exercised)}</td>
                  {i === 0 && (
                    <td rowSpan={list.length}>
                      <Status grant={g} now={now} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

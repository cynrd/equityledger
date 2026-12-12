import type { ReactNode } from "react";

/** A big number with a label above and a note below. */
export function StatCard({ label, value, note, tone, small }: {
  label: string;
  value: string;
  note?: string;
  tone?: "warn";
  small?: boolean;
}) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value${small ? " small" : ""}${tone ? ` ${tone}` : ""}`}>{value}</div>
      {note && <div className="muted">{note}</div>}
    </div>
  );
}

export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <section className="card panel">
      <h2>{title}</h2>
      {subtitle && <p className="muted">{subtitle}</p>}
      {children}
    </section>
  );
}

/** One row of a vesting timeline: a date on the left, what happened on the right. */
export type TimelineRow = {
  date: string;
  text: string;
  tone: "ok" | "muted" | "strong";
  /** Shown after the text on the same row, e.g. a "Show all" button. */
  extra?: ReactNode;
};

export function Timeline({ rows }: { rows: TimelineRow[] }) {
  return (
    <ul className="timeline">
      {rows.map((row, i) => (
        <li key={i}>
          <span>{row.date}</span>
          <span>
            <span className={row.tone}>{row.text}</span>
            {row.extra}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A friendly message in place of data that is not there (yet). */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card empty">
      <h2>{title}</h2>
      <p className="muted">{children}</p>
    </div>
  );
}

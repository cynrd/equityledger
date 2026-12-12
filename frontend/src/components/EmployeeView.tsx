import { useState } from "react";

import { companyName } from "../config";
import { keyHashOf } from "../decode";
import type { Grant, GrantWithRecord, Ledger } from "../types";
import { daysUntil, formatAda, formatDate, formatInt, formatPeriod, MS_PER_DAY, plural } from "../units";
import { buyableNow, vested, vestingSteps, windowCloses } from "../vesting";
import { ExerciseForm } from "./ExerciseForm";
import { Card, EmptyState, StatCard, Timeline, type TimelineRow } from "./ui";

type Props = { ledger: Ledger; keyHash: string | null; shares: bigint | null; now: bigint; reload: () => void };

/** The connected wallet's own grants. */
export function EmployeeView({ ledger, keyHash, shares, now, reload }: Props) {
  // sorted by start date (then seal): the chain lists boxes in no fixed order
  const mine = ledger.grants
    .filter((g) => keyHash !== null && keyHashOf(g.box.grant.employee) === keyHash)
    .sort((a, b) =>
      a.box.grant.vesting_start !== b.box.grant.vesting_start
        ? (a.box.grant.vesting_start < b.box.grant.vesting_start ? -1 : 1)
        : a.box.seal.localeCompare(b.box.seal),
    );
  // the open tab, by the grant's seal (it survives reloads; a position would not)
  const [tab, setTab] = useState<string | null>(null);

  if (mine.length === 0) {
    return (
      <EmptyState title="No grants yet">
        When {companyName()} gives you stock options, they will show up here.
      </EmptyState>
    );
  }

  const grantView = (g: GrantWithRecord, single: boolean) => {
    const leftAt = g.record.employment.left_at;
    // `shares` belongs to the wallet, not to a grant: shown once.
    const props = { grant: g, now, shares: single ? shares : undefined, reload };
    return leftAt !== null && leftAt <= now
      ? <LeftGrant {...props} leftAt={leftAt} windowAbove={single ? null : firstWindowClose(mine, leftAt, now)} />
      : <EmployedGrant {...props} />;
  };

  // One grant: no summary and no tabs, the grant's own figures say it all.
  if (mine.length === 1) {
    return (
      <section className="view">
        <h1>Your options at {companyName()}</h1>
        {grantView(mine[0], true)}
      </section>
    );
  }

  const shown = mine.find((g) => g.box.seal === tab) ?? mine[0];
  return (
    <section className="view">
      <h1>Your options at {companyName()}</h1>
      <Summary grants={mine} now={now} shares={shares} />
      <div className="tabs" role="tablist" aria-label="Your grants">
        {mine.map((g, i) => (
          <button
            key={g.box.seal}
            type="button"
            role="tab"
            className="tab"
            aria-selected={g === shown}
            onClick={() => setTab(g.box.seal)}
          >
            Grant {i + 1} · {plural(g.box.grant.total_options, "option")} from {monthYear(g.box.grant.vesting_start)}
          </button>
        ))}
      </div>
      <div className="view" role="tabpanel" key={shown.box.seal}>
        {grantView(shown, false)}
      </div>
    </section>
  );
}

/** The earliest closing date among the grants that can still be bought from, or null. */
function firstWindowClose(grants: GrantWithRecord[], leftAt: bigint, now: bigint): bigint | null {
  return grants
    .filter((g) => buyableNow(g.box.grant, leftAt, now) > 0n)
    .map((g) => windowCloses(g.box.grant, leftAt))
    .reduce<bigint | null>((min, c) => (min === null || c < min ? c : min), null);
}

/** "Dec 2024". */
const monthYear = (ms: bigint) => formatDate(ms).split(" ").slice(1).join(" ");

/** Totals over all of a person's grants (they share one employment record). */
function Summary({ grants, now, shares }: { grants: GrantWithRecord[]; now: bigint; shares: bigint | null }) {
  const leftAt = grants[0].record.employment.left_at;
  const sharesCard = (
    <StatCard label="Shares you own" value={shares === null ? "..." : formatInt(shares)} note="SHARE tokens in your wallet" />
  );

  if (leftAt !== null && leftAt <= now) {
    const vestedTotal = grants.reduce((sum, g) => sum + vested(g.box.grant, leftAt, leftAt), 0n);
    const buyable = grants.reduce((sum, g) => sum + buyableNow(g.box.grant, leftAt, now), 0n);
    // each grant has its own window: the summary shows the first one to close
    const firstClose = firstWindowClose(grants, leftAt, now);
    const closes = grants.map((g) => windowCloses(g.box.grant, leftAt));
    const sameWindow = closes.every((c) => c === closes[0]);
    return (
      <div className="stats">
        <StatCard label="Vested in total" value={plural(vestedTotal, "option")} note={`over ${grants.length} grants · you left on ${formatDate(leftAt)}`} />
        <StatCard label="You can still buy" value={plural(buyable, "option")} note="from all your grants" />
        {firstClose !== null ? (
          <StatCard
            label="Time left to buy"
            value={plural(daysUntil(now, firstClose), "day")}
            tone="warn"
            note={sameWindow ? `until ${formatDate(firstClose)}` : `the first window closes on ${formatDate(firstClose)}; each grant shows its own`}
          />
        ) : (
          <StatCard label="Time left to buy" value="Closed" small note={`ended on ${formatDate(closes.reduce((a, b) => (b > a ? b : a)))}`} />
        )}
        {sharesCard}
      </div>
    );
  }

  const vestedTotal = grants.reduce((sum, g) => sum + vested(g.box.grant, null, now), 0n);
  const optionsTotal = grants.reduce((sum, g) => sum + g.box.grant.total_options, 0n);
  // the earliest coming step over all grants (same-day steps add up)
  const upcoming = grants.flatMap((g) => vestingSteps(g.box.grant).filter((s) => s.at > now));
  const nextAt = upcoming.reduce<bigint | null>((min, s) => (min === null || s.at < min ? s.at : min), null);
  const nextAmount = upcoming.filter((s) => s.at === nextAt).reduce((sum, s) => sum + s.amount, 0n);
  return (
    <div className="stats">
      <StatCard label="Vested so far" value={plural(vestedTotal, "option")} note={`of ${formatInt(optionsTotal)} over ${grants.length} grants`} />
      {nextAt !== null
        ? <StatCard label="Next step" value={`+${formatInt(nextAmount)}`} note={`on ${formatDate(nextAt)}`} />
        : <StatCard label="Next step" value="None" small note="All your options have vested" />}
      {sharesCard}
    </div>
  );
}

type GrantProps = { grant: GrantWithRecord; now: bigint; shares?: bigint | null; reload: () => void };

/** "Grant of 1,200 options from 1 Jan 2027, 100 every 4 months". */
function grantSummary(g: Grant, withEnd: boolean): string {
  const amounts = vestingSteps(g).map((s) => s.amount);
  const min = amounts.reduce((a, b) => (b < a ? b : a));
  const max = amounts.reduce((a, b) => (b > a ? b : a));
  const each = min === max ? formatInt(min) : `${formatInt(min)} to ${formatInt(max)}`;
  const end = withEnd ? ` until ${formatDate(g.vesting_end)}` : "";
  return `Grant of ${plural(g.total_options, "option")} from ${formatDate(g.vesting_start)}, ${each} every ${formatPeriod(g.vesting_period)}${end}`;
}

const windowDays = (g: Grant) => plural(g.exercise_window / MS_PER_DAY, "day");

/** `windowAbove`: the window date the summary already shows (null: no summary). */
function LeftGrant({ grant, now, shares, reload, leftAt, windowAbove }: GrantProps & { leftAt: bigint; windowAbove: bigint | null }) {
  const g = grant.box.grant;
  const buyable = buyableNow(g, leftAt, now);
  const closes = windowCloses(g, leftAt);
  const open = now < closes;
  const vestedAtLeft = vested(g, leftAt, leftAt);

  const done = vestingSteps(g).filter((s) => s.at <= leftAt && s.amount > 0n);
  const after: TimelineRow[] = [{ date: formatDate(leftAt), text: `You left ${companyName()}`, tone: "strong" }];

  return (
    <>
      <div className="stats">
        <StatCard
          label="You can buy now"
          value={plural(buyable, "option")}
          note={`at ${formatAda(g.exercise_price)} ADA each · ${formatAda(buyable * g.exercise_price)} ADA for all`}
        />
        {closes !== windowAbove && (
          <StatCard
            label="Time left to buy"
            value={plural(daysUntil(now, closes), "day")}
            tone={open ? "warn" : undefined}
            note={`${open ? "until" : "ended on"} ${formatDate(closes)} (${windowDays(g)} after you left)`}
          />
        )}
        {shares !== undefined && (
          <StatCard
            label="Shares you own"
            value={shares === null ? "..." : formatInt(shares)}
            note="SHARE tokens in your wallet"
          />
        )}
      </div>
      <Card title={`How your ${plural(vestedAtLeft, "option")} vested`} subtitle={grantSummary(g, false)}>
        <StepsTimeline steps={done} period={g.vesting_period} after={after} />
      </Card>
      {/* kept even at 0, so a purchase's dialog stays until it is closed */}
      {(buyable > 0n || open) && <ExerciseForm grant={grant} max={buyable} onDone={reload} />}
    </>
  );
}

function EmployedGrant({ grant, now }: GrantProps) {
  const g = grant.box.grant;
  const steps = vestingSteps(g);
  const next = steps.find((s) => s.at > now);

  const done = steps.filter((s) => s.at <= now && s.amount > 0n);
  const after: TimelineRow[] = next
    ? [{ date: formatDate(next.at), text: `next: +${formatInt(next.amount)}`, tone: "muted" }]
    : [];

  return (
    <>
      <div className="stats">
        <StatCard
          label="Vested so far"
          value={plural(vested(g, null, now), "option")}
          note={`of ${formatInt(g.total_options)} · at ${formatAda(g.exercise_price)} ADA each`}
        />
        {next
          ? <StatCard label="Next step" value={`+${formatInt(next.amount)}`} note={`on ${formatDate(next.at)}`} />
          : <StatCard label="Next step" value="None" small note="All your options have vested" />}
        <StatCard
          label="When can I buy?"
          value="After you leave"
          small
          note={`within ${windowDays(g)} of your last day`}
        />
      </div>
      <Card title="Your vesting so far" subtitle={grantSummary(g, true)}>
        <StepsTimeline steps={done} period={g.vesting_period} after={after} />
      </Card>
    </>
  );
}

/** How many vested steps are listed one by one before they are summed up in one line. */
const SHORT_LIST = 3;

type VestStep = { at: bigint; amount: bigint };

const stepRow = (s: VestStep): TimelineRow => ({ date: formatDate(s.at), text: `+${formatInt(s.amount)} vested`, tone: "ok" });

/**
 * The vested steps in one line ("1 Jan 2025 to 22 Nov 2026: +100 every month:
 * 24 steps, 2,400 vested") with a "Show all" button on that line; shown, they
 * are grouped by year, each year opened on its own. Then the `after` rows (the
 * departure, the next step). A few steps are simply listed.
 */
function StepsTimeline({ steps, period, after }: { steps: VestStep[]; period: bigint; after: TimelineRow[] }) {
  const [open, setOpen] = useState(false);
  if (steps.length <= SHORT_LIST) return <Timeline rows={[...steps.map(stepRow), ...after]} />;

  const amounts = steps.map((s) => s.amount);
  const min = amounts.reduce((a, b) => (b < a ? b : a));
  const max = amounts.reduce((a, b) => (b > a ? b : a));
  const total = amounts.reduce((a, b) => a + b, 0n);
  const per = min === max ? `+${formatInt(min)}` : `+${formatInt(min)} to +${formatInt(max)}`;
  const every = formatPeriod(period).replace(/^1 /, "");
  const summary: TimelineRow = {
    date: `${formatDate(steps[0].at)} to ${formatDate(steps[steps.length - 1].at)}`,
    text: `${per} every ${every}: ${steps.length} steps, ${formatInt(total)} vested`,
    tone: "ok",
    extra: (
      <button type="button" className="link-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide steps" : `Show all ${steps.length} steps`}
      </button>
    ),
  };

  // steps by calendar year (UTC, like the dates shown)
  const years = new Map<number, VestStep[]>();
  for (const s of steps) {
    const y = new Date(Number(s.at)).getUTCFullYear();
    years.set(y, [...(years.get(y) ?? []), s]);
  }

  return (
    <>
      <Timeline rows={[summary]} />
      {open && (
        <div className="years">
          {[...years].map(([year, list]) => (
            <details key={year} className="year">
              <summary>
                <span className="year-name">{year}</span>
                <span>
                  {plural(BigInt(list.length), "step")}, +{formatInt(list.reduce((a, s) => a + s.amount, 0n))}
                </span>
                <span className="link-button when-closed">Show</span>
                <span className="link-button when-open">Hide</span>
              </summary>
              <Timeline rows={list.map(stepRow)} />
            </details>
          ))}
        </div>
      )}
      {after.length > 0 && <Timeline rows={after} />}
    </>
  );
}

import { useEffect, useState } from "react";

import { purchasesOf, type Purchase } from "../chain";

import { companyName } from "../config";
import { keyHashOf } from "../decode";
import type { GrantWithRecord, Ledger } from "../types";
import { daysUntil, formatAda, formatDate, formatDateTime, formatDeadline, formatInt, formatPeriod, MS_PER_DAY, plural } from "../units";
import { buyableNow, vested, vestingSteps, windowCloses } from "../vesting";
import { ExerciseForm } from "./ExerciseForm";
import { EmptyState, StatCard, Timeline, type TimelineRow } from "./ui";

type Props = { ledger: Ledger; keyHash: string | null; shares: bigint | null; now: bigint; reload: () => void };

/**
 * The connected wallet's own grants: on top, what can still be bought (or what
 * has vested) and the shares owned; below, one grant at a time as a small
 * calculation (granted, vested, bought, can still buy), with its buy form.
 */
export function EmployeeView({ ledger, keyHash, shares, now, reload }: Props) {
  // sorted by start date (then seal): the chain lists boxes in no fixed order
  const mine = ledger.grants
    .filter((g) => keyHash !== null && keyHashOf(g.box.grant.employee) === keyHash)
    .sort((a, b) =>
      a.box.grant.vesting_start !== b.box.grant.vesting_start
        ? (a.box.grant.vesting_start < b.box.grant.vesting_start ? -1 : 1)
        : a.box.seal.localeCompare(b.box.seal),
    );
  if (mine.length === 0) {
    return (
      <EmptyState title="No grants yet">
        When {companyName()} gives you stock options, they will show up here.
      </EmptyState>
    );
  }

  // all grants share one employment record, so one departure date
  const leftAt = mine[0].record.employment.left_at;
  const left = leftAt !== null && leftAt <= now ? leftAt : null;

  return (
    <section className="view">
      <h1>Your options at {companyName()}</h1>
      {left !== null ? <LeftTop grants={mine} leftAt={left} now={now} shares={shares} /> : <EmployedTop grants={mine} now={now} shares={shares} />}
      <div className="grant-cards">
        {mine.map((g) =>
          left !== null
            ? <LeftGrant key={g.box.seal} grant={g} leftAt={left} now={now} reload={reload} topClose={firstWindowClose(mine, left, now)} />
            : <EmployedGrant key={g.box.seal} grant={g} now={now} />,
        )}
      </div>
    </section>
  );
}

/** "Dec 2024". */
const monthYear = (ms: bigint) => formatDate(ms).split(" ").slice(1).join(" ");

const sum = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n);

/** The earliest closing date among the grants that can still be bought from, or null. */
function firstWindowClose(grants: GrantWithRecord[], leftAt: bigint, now: bigint): bigint | null {
  return grants
    .filter((g) => buyableNow(g.box.grant, leftAt, now) > 0n)
    .map((g) => windowCloses(g.box.grant, leftAt))
    .reduce<bigint | null>((min, c) => (min === null || c < min ? c : min), null);
}

/** "at 1 ADA each", or "at 1 to 2 ADA each" when the grants still to buy from differ. */
function priceNote(grants: GrantWithRecord[], leftAt: bigint, now: bigint): string {
  const open = grants.filter((g) => buyableNow(g.box.grant, leftAt, now) > 0n);
  const prices = (open.length > 0 ? open : grants).map((g) => g.box.grant.exercise_price);
  const min = prices.reduce((a, b) => (b < a ? b : a));
  const max = prices.reduce((a, b) => (b > a ? b : a));
  return min === max ? `at ${formatAda(min)} ADA each` : `at ${formatAda(min)} to ${formatAda(max)} ADA each`;
}

function SharesCard({ shares }: { shares: bigint | null }) {
  return <StatCard label="You own" value={shares === null ? "..." : plural(shares, "share")} note="SHARE tokens in your wallet" />;
}

/** Someone who left: until when they can buy, how many, and what they own. */
function LeftTop({ grants, leftAt, now, shares }: { grants: GrantWithRecord[]; leftAt: bigint; now: bigint; shares: bigint | null }) {
  const buyable = sum(grants.map((g) => buyableNow(g.box.grant, leftAt, now)));
  const close = firstWindowClose(grants, leftAt, now);
  const lastClose = grants.map((g) => windowCloses(g.box.grant, leftAt)).reduce((a, b) => (b > a ? b : a));
  return (
    <>
      <p className="lead">You left {companyName()} on {formatDate(leftAt)}.</p>
      <div className="stats">
        {close !== null ? (
          <StatCard label="Time left to buy" value={plural(daysUntil(now, close), "day")} tone="warn" note={`until ${formatDeadline(close)}`} />
        ) : now >= lastClose ? (
          <StatCard label="Time left to buy" value="Closed" small note={`ended on ${formatDateTime(lastClose)}`} />
        ) : (
          <StatCard label="Time left to buy" value="Nothing left" small note="you have bought everything that vested" />
        )}
        {buyable > 0n ? (
          <StatCard label="You can still buy" value={plural(buyable, "option")} note={priceNote(grants, leftAt, now)} />
        ) : (
          <StatCard
            label="You can still buy"
            value="None"
            small
            note={now >= lastClose ? "the time to buy has ended" : "you have bought everything that vested"}
          />
        )}
        <SharesCard shares={shares} />
      </div>
    </>
  );
}

/** Someone still employed: what has vested, what comes next, what they own. */
function EmployedTop({ grants, now, shares }: { grants: GrantWithRecord[]; now: bigint; shares: bigint | null }) {
  const vestedNow = sum(grants.map((g) => vested(g.box.grant, null, now)));
  const granted = sum(grants.map((g) => g.box.grant.total_options));
  // the earliest coming step over all grants (same-day steps add up)
  const upcoming = grants.flatMap((g) => vestingSteps(g.box.grant).filter((s) => s.at > now));
  const nextAt = upcoming.reduce<bigint | null>((min, s) => (min === null || s.at < min ? s.at : min), null);
  const nextAmount = sum(upcoming.filter((s) => s.at === nextAt).map((s) => s.amount));
  const days = grants[0].box.grant.exercise_window / MS_PER_DAY;
  return (
    <>
      <p className="lead">
        Your options vest while you work at {companyName()}. You can buy them after you leave, within {plural(days, "day")}.
      </p>
      <div className="stats">
        <StatCard label="Vested so far" value={plural(vestedNow, "option")} note={`of ${formatInt(granted)} granted`} />
        {nextAt !== null
          ? <StatCard label="Next step" value={`+${formatInt(nextAmount)}`} note={`on ${formatDate(nextAt)}`} />
          : <StatCard label="Next step" value="None" small note="All your options have vested" />}
        <SharesCard shares={shares} />
      </div>
    </>
  );
}

/** One line of a grant's calculation. */
type Line = { label: string; value: bigint; note?: string; total?: boolean };

function Calculation({ lines }: { lines: Line[] }) {
  return (
    <dl className="calc">
      {lines.map((l) => (
        <div key={l.label} className={l.total ? "calc-total" : undefined}>
          <dt>{l.label}</dt>
          <dd>{formatInt(l.value)}</dd>
          <dd className="muted">{l.note ?? ""}</dd>
        </div>
      ))}
    </dl>
  );
}

function LeftGrant({ grant, leftAt, now, reload, topClose }: { grant: GrantWithRecord; leftAt: bigint; now: bigint; reload: () => void; topClose: bigint | null }) {
  const g = grant.box.grant;
  const vestedAtLeft = vested(g, leftAt, leftAt);
  const buyable = buyableNow(g, leftAt, now);
  const closes = windowCloses(g, leftAt);
  const open = now < closes;
  const expired = vestedAtLeft > g.exercised ? vestedAtLeft - g.exercised : 0n;
  const steps = vestingSteps(g).filter((s) => s.at <= leftAt && s.amount > 0n);
  // the buy form opens under the calculation; it stays open after a purchase,
  // so its dialog is not taken away before the user closes it
  const [buying, setBuying] = useState(false);

  return (
    <section className="card panel grant-card" aria-label={`Grant from ${monthYear(g.vesting_start)}`}>
      <h2>Grant from {monthYear(g.vesting_start)}</h2>
        <Calculation
          lines={[
            { label: "Granted", value: g.total_options, note: `from ${formatDate(g.vesting_start)}` },
            { label: "Vested", value: vestedAtLeft, note: "vesting stopped when you left" },
            { label: "Bought from it", value: g.exercised, note: g.exercised > 0n ? `you paid ${formatAda(g.exercised * g.exercise_price)} ADA` : undefined },
            open
              ? {
                  label: "Can still buy",
                  value: buyable,
                  total: true,
                  note: buyable > 0n ? `at ${formatAda(g.exercise_price)} ADA each` : "you bought everything that vested",
                }
              : {
                  // the window closed: what vested but was not bought is gone
                  label: "Expired, not bought",
                  value: expired,
                  total: true,
                  note: `the time to buy ended on ${formatDateTime(closes)}`,
                },
          ]}
        />
        <Purchases grant={grant} />
        {open && topClose !== null && closes !== topClose && <p className="muted">This grant can be bought until {formatDeadline(closes)}.</p>}
        {buying ? (
          <ExerciseForm grant={grant} max={buyable} onDone={reload} embedded />
        ) : (
          buyable > 0n &&
          open && (
            <button type="button" className="primary" onClick={() => setBuying(true)}>
              Buy from this grant
            </button>
          )
        )}
        <StepsTimeline steps={steps} period={g.vesting_period} after={[{ date: formatDate(leftAt), text: `You left ${companyName()}`, tone: "strong" }]} />
    </section>
  );
}

function EmployedGrant({ grant, now }: { grant: GrantWithRecord; now: bigint }) {
  const g = grant.box.grant;
  const all = vestingSteps(g);
  const next = all.find((s) => s.at > now);
  const vestedNow = vested(g, null, now);
  const steps = all.filter((s) => s.at <= now && s.amount > 0n);

  return (
    <section className="card panel grant-card" aria-label={`Grant from ${monthYear(g.vesting_start)}`}>
      <h2>Grant from {monthYear(g.vesting_start)}</h2>
      <Calculation
        lines={[
          { label: "Granted", value: g.total_options, note: `from ${formatDate(g.vesting_start)}, at ${formatAda(g.exercise_price)} ADA each` },
          { label: "Vested so far", value: vestedNow, total: true, note: next ? `next +${formatInt(next.amount)} on ${formatDate(next.at)}` : "all vested" },
          { label: "Not vested yet", value: g.total_options - vestedNow, note: `until ${formatDate(g.vesting_end)}` },
        ]}
      />
      <StepsTimeline
        steps={steps}
        period={g.vesting_period}
        after={next ? [{ date: formatDate(next.at), text: `next: +${formatInt(next.amount)}`, tone: "muted" }] : []}
      />
    </section>
  );
}

type VestStep = { at: bigint; amount: bigint };

const stepRow = (s: VestStep): TimelineRow => ({ date: formatDate(s.at), text: `+${formatInt(s.amount)} vested`, tone: "ok" });

/**
 * "Show how it vested": hidden at first. Shown: one line with the total, the
 * steps grouped by year (each year opened on its own), then the `after` rows
 * (the departure, the next step).
 */
function StepsTimeline({ steps, period, after }: { steps: VestStep[]; period: bigint; after: TimelineRow[] }) {
  const [open, setOpen] = useState(false);
  if (steps.length === 0) return after.length > 0 ? <Timeline rows={after} /> : null;

  const amounts = steps.map((s) => s.amount);
  const min = amounts.reduce((a, b) => (b < a ? b : a));
  const max = amounts.reduce((a, b) => (b > a ? b : a));
  const per = min === max ? `+${formatInt(min)}` : `+${formatInt(min)} to +${formatInt(max)}`;
  const every = formatPeriod(period);

  // steps by calendar year (UTC, like the dates shown)
  const years = new Map<number, VestStep[]>();
  for (const s of steps) {
    const y = new Date(Number(s.at)).getUTCFullYear();
    years.set(y, [...(years.get(y) ?? []), s]);
  }

  return (
    <div>
      <button type="button" className="link-button no-indent" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide how it vested" : `Show how it vested (${plural(BigInt(steps.length), "step")})`}
      </button>
      {open && (
        <>
          <Timeline
            rows={[
              {
                date: `${formatDate(steps[0].at)} to ${formatDate(steps[steps.length - 1].at)}`,
                text: `${per} every ${every}: ${formatInt(sum(amounts))} vested`,
                tone: "ok",
              },
            ]}
          />
          <div className="years">
            {[...years].map(([year, list]) => (
              <details key={year} className="year">
                <summary>
                  <span className="year-name">{year}</span>
                  <span>
                    {plural(BigInt(list.length), "step")}, +{formatInt(sum(list.map((s) => s.amount)))}
                  </span>
                  <span className="link-button when-closed">Show</span>
                  <span className="link-button when-open">Hide</span>
                </summary>
                <Timeline rows={list.map(stepRow)} />
              </details>
            ))}
          </div>
          {after.length > 0 && <Timeline rows={after} />}
        </>
      )}
    </div>
  );
}

/** How often, and how many times, to ask again while the history lags behind the total. */
const HISTORY_RETRY_MS = 4000;
const HISTORY_RETRIES = 15;

/**
 * Each purchase from this grant: date, amount, and a link to the transaction
 * (the proof). The provider computes its history lists a little after the
 * boxes, so when the purchases add up to less than the grant's total bought,
 * the list is incomplete: ask again until they match.
 */
function Purchases({ grant }: { grant: GrantWithRecord }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Purchase[] | null>(null);
  const boxRef = `${grant.box.ref.txHash}#${grant.box.ref.outputIndex}`;
  const bought = grant.box.grant.exercised;

  useEffect(() => {
    if (bought === 0n || !open) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = (left: number) =>
      purchasesOf(grant.box.seal)
        .then((p) => {
          if (!current) return;
          setList(p);
          const listed = p.reduce((a, x) => a + x.quantity, 0n);
          if (listed < bought && left > 0) timer = setTimeout(() => read(left - 1), HISTORY_RETRY_MS);
        })
        .catch((e: unknown) => console.warn("EquityLedger: could not read the purchases", e));
    read(HISTORY_RETRIES);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [grant.box.seal, boxRef, bought, open]);

  if (bought === 0n) return null;
  const listed = list?.reduce((a, x) => a + x.quantity, 0n) ?? 0n;
  return (
    <div className="purchases-block">
      <button type="button" className="link-button no-indent" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide your purchases" : "Show your purchases"}
      </button>
      {!open ? null : list === null ? (
        <p className="muted">Loading<span className="dots" aria-hidden="true" /></p>
      ) : (
        <ul className="purchases">
          {list.map((p) => (
            <li key={p.txHash}>
              <span title={`${new Date(Number(p.at)).toLocaleString()} your time`}>{formatDateTime(p.at)}</span>
              <span className="purchase-qty">bought {formatInt(p.quantity)}</span>
              <a href={`https://preprod.cardanoscan.io/transaction/${p.txHash}`} target="_blank" rel="noreferrer">
                transaction
              </a>
            </li>
          ))}
        </ul>
      )}
      {open && list !== null && listed < bought && <p className="muted">Updating: the latest purchase is still being indexed...</p>}
    </div>
  );
}

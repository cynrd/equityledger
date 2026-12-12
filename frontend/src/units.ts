// Conversions between what people type or read and the on-chain integers.
// Each parser throws an Error whose message can be shown next to the form.

import { deserializeAddress } from "@meshsdk/core";

export const MS_PER_DAY = 86_400_000n;
// On-chain periods have a fixed length and calendar months do not, so a month
// is counted as 30 days.
export const MS_PER_MONTH = 30n * MS_PER_DAY;

const LOVELACE_PER_ADA = 1_000_000n;

// --- Parsing form input ---------------------------------------------------

/** A date input's value ("YYYY-MM-DD") as POSIX ms at 00:00 UTC. */
export function dateToMs(isoDate: string, field: string): bigint {
  const ms = Date.parse(isoDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || Number.isNaN(ms)) throw new Error(`${field}: pick a date`);
  return BigInt(ms);
}

/** A whole number greater than zero. */
export function positiveInt(text: string, field: string): bigint {
  if (!/^\d+$/.test(text.trim()) || BigInt(text.trim()) === 0n) {
    throw new Error(`${field}: enter a whole number greater than 0`);
  }
  return BigInt(text.trim());
}

/** An ADA amount with at most 6 decimals, in lovelace. */
export function adaToLovelace(text: string, field: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!match) throw new Error(`${field}: enter an ADA amount, e.g. 2 or 1.5`);
  const [, whole, fraction = ""] = match;
  return BigInt(whole) * LOVELACE_PER_ADA + BigInt(fraction.padEnd(6, "0"));
}

/** A wallet address (addr_test1...) or a bare payment key hash, as a key hash. */
export function walletToKeyHash(text: string, field: string): string {
  const value = text.trim();
  if (/^[0-9a-fA-F]{56}$/.test(value)) return value.toLowerCase();
  try {
    const hash = deserializeAddress(value).pubKeyHash;
    if (hash) return hash.toLowerCase();
  } catch {
    // fall through to the message below
  }
  throw new Error(`${field}: paste the employee's wallet address (addr_test1...)`);
}

// --- Showing values -------------------------------------------------------

const intFormat = new Intl.NumberFormat("en-US");

/** 1200n -> "1,200". */
export const formatInt = (n: bigint): string => intFormat.format(n);

/** "1 option" / "2 options". */
export const plural = (n: bigint, word: string): string => `${formatInt(n)} ${word}${n === 1n ? "" : "s"}`;

// Fixed names: Intl's en-GB writes "Sept", the approved mockup "Sep".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** POSIX ms as "1 May 2027" (UTC). */
export function formatDate(ms: bigint): string {
  const d = new Date(Number(ms));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const hhmm = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

/** POSIX ms as "12 Dec 2026, 18:09 UTC": every date and time on the page is UTC. */
export function formatDateTime(ms: bigint): string {
  const d = new Date(Number(ms));
  return `${formatDate(ms)}, ${hhmm(d.getUTCHours(), d.getUTCMinutes())} UTC`;
}

/**
 * Like formatDateTime, plus the device's clock in brackets when it differs:
 * "12 Mar 2027, 14:32 UTC (11:32 your time)". Only for a deadline to act on.
 */
export function formatDeadline(ms: bigint): string {
  const d = new Date(Number(ms));
  if (d.getTimezoneOffset() === 0) return formatDateTime(ms);
  const sameDay = d.getDate() === d.getUTCDate();
  const local = sameDay ? hhmm(d.getHours(), d.getMinutes()) : `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hhmm(d.getHours(), d.getMinutes())}`;
  return `${formatDateTime(ms)} (${local} your time)`;
}

/** Today as "YYYY-MM-DD" (UTC), for date inputs. */
export const todayIso = (): string => new Date().toISOString().slice(0, 10);

/**
 * ADA with at most 2 decimals, trailing zeros dropped ("1", "0.5", "187.85"),
 * as wallets show it. Rounded up by default, so an amount to pay is never
 * shown smaller than it is; a balance passes "down", so it is never shown
 * larger than it is.
 */
export function formatAda(lovelace: bigint, round: "up" | "down" = "up"): string {
  const unit = LOVELACE_PER_ADA / 100n; // one hundredth of an ADA
  const cents = round === "up" ? (lovelace + unit - 1n) / unit : lovelace / unit;
  const fraction = (cents % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${formatInt(cents / 100n)}${fraction ? `.${fraction}` : ""}`;
}

/** Whole days from `from` until `to`, rounded up (0 when `to` has passed). */
export function daysUntil(from: bigint, to: bigint): bigint {
  if (to <= from) return 0n;
  return (to - from + MS_PER_DAY - 1n) / MS_PER_DAY;
}

/** A vesting period in words: "4 months", "1 month", or days when not whole months. */
export function formatPeriod(ms: bigint): string {
  if (ms % MS_PER_MONTH === 0n) return plural(ms / MS_PER_MONTH, "month");
  return plural(ms / MS_PER_DAY, "day");
}

/** A long key hash shortened for display: "a1b2c3d4…9f8e". */
export const shortHash = (hash: string): string => `${hash.slice(0, 8)}…${hash.slice(-4)}`;

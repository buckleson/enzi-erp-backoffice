import type { CreditEntry } from "../sales/store-credit";
import { creditBalance } from "../sales/store-credit";
import { LOYALTY_RULES } from "../sales/customer";
import { balance, expiringWithin, type PointEntry } from "../sales/loyalty";
import type { TrialRow } from "./journal";
import { toMinor } from "./money";

export type LiabilityCheck = {
  /** Closing balance of the ledger account, minor units. */
  gl: number;
  /** What the customer records add up to, minor units. */
  subledger: number;
  /** Ledger less customer records; 0 when they agree. */
  difference: number;
};

const check = (gl: number, subledger: number): LiabilityCheck => ({ gl, subledger, difference: gl - subledger + 0 });
const closing = (rows: readonly TrialRow[], code: string) => rows.find((r) => r.code === code)?.closing ?? 0;
const customers = (entries: readonly { customerId: string }[]) => [...new Set(entries.map((e) => e.customerId))];

/** Store credit: account 2400 against the sum of the customers' credit balances (rupees, taken to paise). */
export function storeCreditCheck(rows: readonly TrialRow[], entries: readonly CreditEntry[]): LiabilityCheck {
  const total = customers(entries).reduce((n, id) => n + toMinor(creditBalance(entries, id), "INR"), 0);
  return check(closing(rows, "2400"), total);
}

/** Points: account 2410 against the sum of the customers' live points times the value of a point. */
export function pointsCheck(rows: readonly TrialRow[], entries: readonly PointEntry[], today: string): LiabilityCheck {
  const points = customers(entries).reduce((n, id) => n + balance(entries, id, today), 0);
  return check(closing(rows, "2410"), toMinor(points * LOYALTY_RULES.pointValue, "INR"));
}

export type ExpiryBuckets = { within30: number; within60: number; within90: number; later: number };

/** Live points by when they lapse: in 1-30 days, 31-60, 61-90 and after that. */
export function pointExpiryBuckets(entries: readonly PointEntry[], today: string): ExpiryBuckets {
  const sum = (f: (id: string) => number) => customers(entries).reduce((n, id) => n + f(id), 0);
  const upTo = (days: number) => sum((id) => expiringWithin(entries, id, days, today));
  const a = upTo(30);
  const b = upTo(60);
  const c = upTo(90);
  return { within30: a, within60: b - a, within90: c - b, later: sum((id) => balance(entries, id, today)) - c };
}

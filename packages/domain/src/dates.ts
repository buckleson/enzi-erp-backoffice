/** Today's calendar date in the machine's local time zone, as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/** Milliseconds (UTC midnight) of a real calendar date written YYYY-MM-DD; throws one sentence for anything else, like 2026-13-01 or 2026-02-30. */
export function isoDayMs(day: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const ms = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  const back = Number.isNaN(ms) ? "" : new Date(ms).toISOString().slice(0, 10);
  if (!m || back !== day) throw new Error("Give the received date as YYYY-MM-DD.");
  return ms;
}

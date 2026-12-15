import type { Order } from "../sales/order";
import type { TillSession } from "../sales/till";
import type { SettlementRow } from "./post-selling";

export const SETTLEMENT_HEADERS = ["ref", "gross", "fee", "feeGst", "net", "payoutOn"] as const;
/** The demo gateway charges 2 % of the gross plus 18 % GST on that fee. */
export const GATEWAY_FEE_RATE = 0.02;
export const GATEWAY_FEE_GST_RATE = 0.18;

export type ParsedSettlement = { ok: true; rows: SettlementRow[] } | { ok: false; error: string };
export type Clearing = "1140" | "1130";
export type MatchedRow = SettlementRow & ({ status: "matched"; clearing: Clearing } | { status: "unmatched"; reason: string });

const paise = (n: number) => Math.round(n * 100);
const AMOUNT = /^\d+(\.\d{1,2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (s: string) => {
  if (!DATE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d!));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m! - 1 && t.getUTCDate() === d;
};

/** Reads a settlement CSV (header ref,gross,fee,feeGst,net,payoutOn; amounts in rupees). The first bad line is named in the refusal. */
export function parseSettlementCsv(text: string): ParsedSettlement {
  const lines = text.split(/\r?\n/).map((l, i) => ({ no: i + 1, cells: l.split(",").map((c) => c.trim()), blank: l.trim() === "" }));
  const [head, ...body] = lines.filter((l) => !l.blank);
  if (!head || head.cells.join(",") !== SETTLEMENT_HEADERS.join(",")) return { ok: false, error: `Line ${head?.no ?? 1}: the header must be ${SETTLEMENT_HEADERS.join(",")}.` };
  if (body.length === 0) return { ok: false, error: "The file has no rows." };
  const rows: SettlementRow[] = [];
  for (const { no, cells } of body) {
    if (cells.length !== SETTLEMENT_HEADERS.length) return { ok: false, error: `Line ${no}: expected ${SETTLEMENT_HEADERS.length} columns, found ${cells.length}.` };
    const [ref, ...rest] = cells;
    if (!ref) return { ok: false, error: `Line ${no}: the ref is empty.` };
    const bad = SETTLEMENT_HEADERS.slice(1, 5).find((_, i) => !AMOUNT.test(rest[i]));
    if (bad) return { ok: false, error: `Line ${no}: ${bad} must be rupees and paise, zero or more.` };
    const [gross, fee, feeGst, net] = rest.slice(0, 4).map(Number);
    if (!realDate(rest[4])) return { ok: false, error: `Line ${no}: payoutOn must be a date like 2026-12-10.` };
    if (paise(net) + paise(fee) + paise(feeGst) !== paise(gross)) return { ok: false, error: `Line ${no}: net + fee + feeGst is not the gross.` };
    rows.push({ ref, gross, fee, feeGst, net, payoutOn: rest[4] });
  }
  return { ok: true, rows };
}

/** Card and UPI the till counted at close: what the gateway should pay out for the session. */
const tillGross = (s: TillSession): number | undefined => (s.counted ? (paise(s.counted.card) + paise(s.counted.upi)) / 100 : undefined);

/**
 * Matches each row by order gateway ref (clearing 1140) or till session id (clearing 1130). A gross that differs, an unknown ref,
 * a ref repeated in the file or one already settled stays unmatched with the reason.
 */
export function matchRows(
  rows: readonly SettlementRow[],
  known: { orders: readonly Order[]; tillSessions: readonly TillSession[]; settledRefs?: ReadonlySet<string> },
): MatchedRow[] {
  const seen = new Set<string>();
  return rows.map((row): MatchedRow => {
    const unmatched = (reason: string): MatchedRow => ({ ...row, status: "unmatched", reason });
    if (seen.has(row.ref)) return unmatched("This ref appears more than once in the file.");
    seen.add(row.ref);
    if (known.settledRefs?.has(row.ref)) return unmatched("This ref is already settled.");
    const order = known.orders.find((o) => o.payment.gatewayRef === row.ref);
    if (order) {
      return paise(order.payment.amount) === paise(row.gross)
        ? { ...row, status: "matched", clearing: "1140" }
        : unmatched(`Gross ${row.gross} differs from the order payment ${order.payment.amount}.`);
    }
    const session = known.tillSessions.find((s) => s.id === row.ref);
    if (session) {
      const expected = tillGross(session);
      if (session.status === "open" || expected === undefined) return unmatched("The till session is not closed.");
      if (paise(expected) === 0 && paise(row.gross) === 0) return unmatched("nothing to settle for this till session");
      return paise(expected) === paise(row.gross) ? { ...row, status: "matched", clearing: "1130" } : unmatched(`Gross ${row.gross} differs from the till card and UPI ${expected}.`);
    }
    return unmatched("No order or till session has this ref.");
  });
}

/** One demo gateway row for a gross in rupees: fee 2 %, GST 18 % of the fee, net the rest, all to the paise. */
export function demoRow(ref: string, gross: number, payoutOn: string): SettlementRow {
  const g = paise(gross);
  const fee = Math.round(g * GATEWAY_FEE_RATE);
  const feeGst = Math.round(fee * GATEWAY_FEE_GST_RATE);
  return { ref, gross, fee: fee / 100, feeGst: feeGst / 100, net: (g - fee - feeGst) / 100, payoutOn };
}

/** A demo settlement file for web orders paid through the gateway, skipping refs already settled. */
export function demoSettlementCsv(orders: readonly Order[], payoutOn: string, settledRefs: ReadonlySet<string> = new Set()): string {
  const rows = orders.filter((o) => o.payment.amount > 0 && !settledRefs.has(o.payment.gatewayRef)).map((o) => demoRow(o.payment.gatewayRef, o.payment.amount, payoutOn));
  return [SETTLEMENT_HEADERS.join(","), ...rows.map((r) => [r.ref, r.gross, r.fee, r.feeGst, r.net, r.payoutOn].join(","))].join("\n");
}

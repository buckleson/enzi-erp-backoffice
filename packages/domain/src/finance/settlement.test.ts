import { describe, expect, it } from "vitest";
import type { Order } from "../sales/order";
import type { TillSession } from "../sales/till";
import { demoRow, demoSettlementCsv, matchRows, parseSettlementCsv } from "./settlement";

const order = (ref: string, amount: number) => ({ payment: { gatewayRef: ref, amount } }) as unknown as Order;
const session = (id: string, card: number, upi = 0): TillSession =>
  ({ id, storeId: "s", openedAt: "", openedBy: "", float: 0, status: "closed", counted: { cash: 0, card, upi, "store-credit": 0, points: 0 } }) as TillSession;
const H = "ref,gross,fee,feeGst,net,payoutOn";

describe("parseSettlementCsv", () => {
  it("reads rows", () => {
    const r = parseSettlementCsv(`${H}\nDEMO-PAY-1,1000,20,3.6,976.4,2026-12-10\n`);
    expect(r).toEqual({ ok: true, rows: [{ ref: "DEMO-PAY-1", gross: 1000, fee: 20, feeGst: 3.6, net: 976.4, payoutOn: "2026-12-10" }] });
  });
  it("refuses a bad header, bad amount, bad date, wrong sum and names the line", () => {
    expect(parseSettlementCsv("a,b")).toMatchObject({ ok: false, error: expect.stringContaining("Line 1") });
    expect(parseSettlementCsv(`${H}\nX,abc,1,1,1,2026-12-10`)).toMatchObject({ ok: false, error: expect.stringContaining("Line 2") });
    expect(parseSettlementCsv(`${H}\n\nX,10,1,1,8,2026-13-45`)).toMatchObject({ ok: false, error: expect.stringContaining("Line 3") });
    expect(parseSettlementCsv(`${H}\nX,10,1,1,9,2026-12-10`)).toMatchObject({ ok: false, error: expect.stringContaining("not the gross") });
    expect(parseSettlementCsv(`${H}\nX,10,1`)).toMatchObject({ ok: false });
    expect(parseSettlementCsv(H)).toMatchObject({ ok: false });
  });
});

describe("matchRows", () => {
  const known = { orders: [order("DEMO-PAY-1", 1000)], tillSessions: [session("ses-1", 300, 200)] };
  it("matches orders to 1140 and sessions to 1130, else unmatched with a reason", () => {
    const rows = [demoRow("DEMO-PAY-1", 1000, "2026-12-10"), demoRow("ses-1", 500, "2026-12-10"), demoRow("DEMO-PAY-1", 1000, "2026-12-10"), demoRow("DEMO-PAY-9", 10, "2026-12-10"), demoRow("ses-1x", 5, "2026-12-10")];
    const out = matchRows(rows, known);
    expect(out.map((r) => r.status)).toEqual(["matched", "matched", "unmatched", "unmatched", "unmatched"]);
    expect([out[0], out[1]].map((r) => r.status === "matched" && r.clearing)).toEqual(["1140", "1130"]);
  });
  it("refuses a gross mismatch and an already settled ref", () => {
    const [a, b] = matchRows([demoRow("DEMO-PAY-1", 999, "2026-12-10"), demoRow("ses-1", 500, "2026-12-10")], { ...known, settledRefs: new Set(["ses-1"]) });
    expect(a).toMatchObject({ status: "unmatched", reason: expect.stringContaining("differs") });
    expect(b).toMatchObject({ status: "unmatched", reason: expect.stringContaining("already") });
  });
});

describe("demo file", () => {
  it("is paise exact: fee 2 %, GST 18 % of the fee", () => {
    expect(demoRow("r", 5098, "2026-12-10")).toMatchObject({ fee: 101.96, feeGst: 18.35, net: 4977.69 });
    for (const g of [1, 99.99, 3799, 2499]) {
      const r = demoRow("r", g, "2026-12-10");
      expect(Math.round(r.net * 100) + Math.round(r.fee * 100) + Math.round(r.feeGst * 100)).toBe(Math.round(g * 100));
    }
  });
  it("round-trips through the parser and skips settled refs", () => {
    const csv = demoSettlementCsv([order("DEMO-PAY-1", 5098), order("DEMO-PAY-2", 100), order("DEMO-PAY-3", 0)], "2026-12-10", new Set(["DEMO-PAY-2"]));
    const parsed = parseSettlementCsv(csv);
    expect(parsed.ok && parsed.rows.map((r) => r.ref)).toEqual(["DEMO-PAY-1"]);
  });
});

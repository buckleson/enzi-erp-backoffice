// S6.20 edges: parseSettlementCsv quirks and refusals, matchRows reasons, demo rows to the paise (plan S6.20 AC 2 and 4, ADR-061).
import { describe, expect, it } from "vitest";
import type { Order } from "../sales/order";
import type { TillSession } from "../sales/till";
import { demoRow, demoSettlementCsv, matchRows, parseSettlementCsv, type MatchedRow } from "./settlement";
import type { SettlementRow } from "./post-selling";

const H = "ref,gross,fee,feeGst,net,payoutOn";
const order = (ref: string, amount: number) => ({ payment: { gatewayRef: ref, amount } }) as unknown as Order;
const session = (id: string, over: Partial<TillSession> = {}): TillSession =>
  ({
    id,
    storeId: "s",
    openedAt: "",
    openedBy: "",
    float: 2000,
    status: "closed",
    counted: { cash: 2000, card: 300, upi: 200, "store-credit": 0, points: 0 },
    ...over,
  }) as TillSession;
const row = (ref: string, gross: number): SettlementRow => demoRow(ref, gross, "2026-12-10");
const refusal = (text: string) => {
  const r = parseSettlementCsv(text);
  return r.ok ? "accepted" : r.error;
};
const reason = (m: MatchedRow) => (m.status === "unmatched" ? m.reason : `matched ${m.clearing}`);

describe("parseSettlementCsv: CSV quirks (AC 2)", () => {
  const ok = { ref: "DEMO-PAY-1", gross: 1000, fee: 20, feeGst: 3.6, net: 976.4, payoutOn: "2026-12-10" };

  it("reads CRLF line ends and a trailing newline", () => {
    expect(parseSettlementCsv(`${H}\r\nDEMO-PAY-1,1000,20,3.6,976.4,2026-12-10\r\n`)).toEqual({ ok: true, rows: [ok] });
  });

  it("trims spaces around the header and the cells", () => {
    const text = ` ref , gross ,fee, feeGst ,net,payoutOn \n  DEMO-PAY-1 , 1000 ,20,3.6, 976.4 , 2026-12-10  `;
    expect(parseSettlementCsv(text)).toEqual({ ok: true, rows: [ok] });
  });

  it("skips blank lines between rows but names the physical line of a bad one", () => {
    const text = `${H}\n\nDEMO-PAY-1,1000,20,3.6,976.4,2026-12-10\n   \nDEMO-PAY-2,10,1,1,9,2026-12-10`;
    expect(refusal(text)).toMatch(/^Line 5: .*not the gross/);
  });

  it("accepts a UTF-8 byte order mark before the header (exported spreadsheets add one)", () => {
    expect(parseSettlementCsv(`﻿${H}\nDEMO-PAY-1,1000,20,3.6,976.4,2026-12-10`)).toEqual({ ok: true, rows: [ok] });
  });

  it("refuses an empty file, a whitespace-only file and a header-only file", () => {
    expect(refusal("")).toMatch(/^Line 1: the header must be/);
    expect(refusal(" \r\n\n")).toMatch(/^Line 1: the header must be/);
    expect(refusal(`${H}\r\n\r\n`)).toBe("The file has no rows.");
  });

  it("names the header's own line when blank lines come first", () => {
    expect(refusal("\n\nref,gross")).toMatch(/^Line 3: the header must be/);
  });

  it("refuses a header in another case or order, or with an extra column", () => {
    expect(refusal("Ref,Gross,Fee,FeeGst,Net,PayoutOn\nX,1,0,0,1,2026-12-10")).toMatch(/^Line 1/);
    expect(refusal("ref,fee,gross,feeGst,net,payoutOn\nX,1,0,0,1,2026-12-10")).toMatch(/^Line 1/);
    expect(refusal(`${H},note\nX,1,0,0,1,2026-12-10,a`)).toMatch(/^Line 1/);
  });

  it("refuses too few and too many columns, a trailing comma included, naming the line", () => {
    expect(refusal(`${H}\nX,1,0,0,1`)).toBe("Line 2: expected 6 columns, found 5.");
    expect(refusal(`${H}\nX,1,0,0,1,2026-12-10,`)).toBe("Line 2: expected 6 columns, found 7.");
  });

  it("refuses quoted fields and a thousands comma without crashing", () => {
    expect(refusal(`${H}\n"X","1","0","0","1","2026-12-10"`)).toMatch(/^Line 2: gross must be rupees and paise/);
    expect(refusal(`${H}\nX,"1,000",0,0,1000,2026-12-10`)).toMatch(/^Line 2: expected 6 columns/);
  });

  it.each([
    ["₹1000", "gross"],
    ["-10", "gross"],
    ["10.005", "gross"],
    [".5", "gross"],
    ["1e3", "gross"],
    ["", "gross"],
    ["Infinity", "gross"],
  ])("refuses gross %j naming the line and the column", (gross, col) => {
    expect(refusal(`${H}\nX,1,0,0,1,2026-12-10\nY,${gross},0,0,1,2026-12-10`)).toMatch(new RegExp(`^Line 3: ${col} must be`));
  });

  it("names the right column for a bad fee, feeGst and net", () => {
    expect(refusal(`${H}\nX,1,x,0,1,2026-12-10`)).toMatch(/^Line 2: fee must be/);
    expect(refusal(`${H}\nX,1,0,-0,1,2026-12-10`)).toMatch(/^Line 2: feeGst must be/);
    expect(refusal(`${H}\nX,1,0,0,₹1,2026-12-10`)).toMatch(/^Line 2: net must be/);
  });

  it("refuses an empty ref", () => {
    expect(refusal(`${H}\n ,1,0,0,1,2026-12-10`)).toBe("Line 2: the ref is empty.");
  });

  it.each(["2026-13-01", "2026-12-32", "10/12/2026", "2026-1-5", "", "2026-12-10T00:00"])("refuses payoutOn %j", (d) => {
    expect(refusal(`${H}\nX,1,0,0,1,${d}`)).toMatch(/^Line 2: payoutOn must be a date/);
  });

  it.each(["2026-02-30", "2026-02-29", "2026-04-31"])("refuses the calendar-impossible payoutOn %s", (d) => {
    expect(refusal(`${H}\nX,1,0,0,1,${d}`)).toMatch(/^Line 2: payoutOn must be a date/);
  });

  it("accepts a real leap day", () => {
    expect(parseSettlementCsv(`${H}\nX,1,0,0,1,2028-02-29`)).toMatchObject({ ok: true });
  });

  it("refuses a sum off by one paisa either way, and accepts float-unfriendly sums that are exact in paise", () => {
    expect(refusal(`${H}\nX,1000,20,3.6,976.41,2026-12-10`)).toMatch(/^Line 2: net \+ fee \+ feeGst is not the gross/);
    expect(refusal(`${H}\nX,1000,20,3.6,976.39,2026-12-10`)).toMatch(/not the gross/);
    expect(parseSettlementCsv(`${H}\nX,0.3,0.1,0.2,0,2026-12-10`)).toMatchObject({ ok: true });
    expect(parseSettlementCsv(`${H}\nX,1.15,0.05,0.01,1.09,2026-12-10`)).toMatchObject({ ok: true });
  });

  it("parses a zero row (the matcher, not the parser, decides about it)", () => {
    expect(parseSettlementCsv(`${H}\nX,0,0,0,0,2026-12-10`)).toEqual({ ok: true, rows: [{ ref: "X", gross: 0, fee: 0, feeGst: 0, net: 0, payoutOn: "2026-12-10" }] });
  });

  it("names only the first bad line when several are bad", () => {
    expect(refusal(`${H}\nA,1,0,0,1,2026-12-10\nB,x,0,0,1,2026-12-10\nC,1,0,0,1,bad`)).toMatch(/^Line 3: /);
  });
});

describe("matchRows (AC 2)", () => {
  const known = {
    orders: [order("DEMO-PAY-1", 1000), order("DEMO-PAY-2", 99.99)],
    tillSessions: [session("ses-1"), session("ses-open", { status: "open", counted: undefined }), session("ses-nocard", { counted: { cash: 5000, card: 0, upi: 0, "store-credit": 0, points: 0 } }), session("ses-uncounted", { counted: undefined })],
  };

  it("keeps the rows' order and length and does not touch the input", () => {
    const rows = [row("DEMO-PAY-9", 1), row("DEMO-PAY-1", 1000)];
    const copy = structuredClone(rows);
    const out = matchRows(rows, known);
    expect(rows).toEqual(copy);
    expect(out.map((r) => r.ref)).toEqual(["DEMO-PAY-9", "DEMO-PAY-1"]);
    expect(out[1]).toEqual({ ...rows[1], status: "matched", clearing: "1140" });
  });

  it("matches a till session to 1130 on counted card + UPI, to the paise", () => {
    expect(reason(matchRows([row("ses-1", 500)], known)[0]!)).toBe("matched 1130");
    expect(reason(matchRows([row("ses-1", 500.01)], known)[0]!)).toMatch(/differs from the till card and UPI 500/);
    expect(reason(matchRows([row("ses-1", 300)], known)[0]!)).toMatch(/differs/);
  });

  it("refuses an order gross one paisa off on either side", () => {
    expect(reason(matchRows([row("DEMO-PAY-2", 99.98)], known)[0]!)).toMatch(/differs from the order payment 99.99/);
    expect(reason(matchRows([row("DEMO-PAY-2", 100)], known)[0]!)).toMatch(/differs/);
    expect(reason(matchRows([row("DEMO-PAY-2", 99.99)], known)[0]!)).toBe("matched 1140");
  });

  it("leaves an open or uncounted till session unmatched as not closed", () => {
    const out = matchRows([row("ses-open", 0), row("ses-uncounted", 500)], known);
    expect(out.map(reason)).toEqual(["The till session is not closed.", "The till session is not closed."]);
  });

  it("a till session with no card or UPI does not match a non-zero gross", () => {
    expect(reason(matchRows([row("ses-nocard", 50)], known)[0]!)).toMatch(/differs/);
  });

  it("matches refs exactly: a lower-case ref or an inner space is unknown", () => {
    const out = matchRows([row("demo-pay-1", 1000), row("DEMO-PAY- 1", 1000)], known);
    expect(out.map(reason)).toEqual(["No order or till session has this ref.", "No order or till session has this ref."]);
  });

  it("matches a ref that came through the parser with spaces around it", () => {
    const parsed = parseSettlementCsv(`${H}\n  DEMO-PAY-1  ,1000,20,3.6,976.4,2026-12-10`);
    expect(parsed.ok && matchRows(parsed.rows, known).map(reason)).toEqual(["matched 1140"]);
  });

  it("a ref repeated in the file is unmatched every time after the first, even if the first was a mismatch", () => {
    const out = matchRows([row("DEMO-PAY-1", 1), row("DEMO-PAY-1", 1000), row("DEMO-PAY-1", 1000)], known);
    expect(out.map((r) => r.status)).toEqual(["unmatched", "unmatched", "unmatched"]);
    expect(reason(out[1]!)).toBe("This ref appears more than once in the file.");
  });

  it("an already settled ref is unmatched for orders and till sessions alike, and settled wins over a gross check", () => {
    const out = matchRows([row("DEMO-PAY-1", 1), row("ses-1", 500)], { ...known, settledRefs: new Set(["DEMO-PAY-1", "ses-1"]) });
    expect(out.map(reason)).toEqual(["This ref is already settled.", "This ref is already settled."]);
  });

  it("with nothing known every row is unknown; an empty file gives no rows", () => {
    expect(matchRows([row("DEMO-PAY-1", 1000)], { orders: [], tillSessions: [] }).map(reason)).toEqual(["No order or till session has this ref."]);
    expect(matchRows([], known)).toEqual([]);
  });
});

describe("demo rows (AC 4)", () => {
  const halfUp = (n: number, d: number) => Math.floor((n * 2 + d) / (2 * d)); // round(n / d) half up, integers only

  it("fee is 2 % and fee GST 18 % of the fee, half up, net the rest, for every gross up to ₹2,000", () => {
    for (let g = 0; g <= 200_000; g++) {
      const r = demoRow("r", g / 100, "2026-12-10");
      const fee = halfUp(g * 2, 100);
      const gst = halfUp(fee * 18, 100);
      if (Math.round(r.fee * 100) !== fee || Math.round(r.feeGst * 100) !== gst || Math.round(r.net * 100) !== g - fee - gst) {
        throw new Error(`gross ${g} paise: got ${JSON.stringify(r)}`);
      }
    }
  });

  it("rounds the half paisa up for the fee and for the GST", () => {
    expect(demoRow("r", 0.25, "d")).toMatchObject({ fee: 0.01, feeGst: 0, net: 0.24 }); // fee 0.5 paise -> 1
    expect(demoRow("r", 12.5, "d")).toMatchObject({ fee: 0.25, feeGst: 0.05, net: 12.2 }); // GST 4.5 paise -> 5
    expect(demoRow("r", 0.24, "d")).toMatchObject({ fee: 0, feeGst: 0, net: 0.24 });
  });

  it("a zero gross is all zeros; a large gross stays exact", () => {
    expect(demoRow("r", 0, "d")).toMatchObject({ gross: 0, fee: 0, feeGst: 0, net: 0 });
    expect(demoRow("r", 9_999_999.99, "d")).toMatchObject({ fee: 200000, feeGst: 36000, net: 9763999.99 });
  });

  it("the demo file round-trips through the parser to the same rows and the matcher matches them all", () => {
    const orders = [order("DEMO-PAY-1", 5098), order("DEMO-PAY-2", 12.5), order("DEMO-PAY-3", 0.25), order("DEMO-PAY-4", 3799)];
    const csv = demoSettlementCsv(orders, "2026-12-12");
    const parsed = parseSettlementCsv(csv);
    expect(parsed.ok && parsed.rows).toEqual(orders.map((o) => demoRow(o.payment.gatewayRef, o.payment.amount, "2026-12-12")));
    expect(parsed.ok && matchRows(parsed.rows, { orders, tillSessions: [] }).every((r) => r.status === "matched")).toBe(true);
  });

  it("with nothing left to settle the file is the header only, which the parser refuses as having no rows", () => {
    const csv = demoSettlementCsv([order("DEMO-PAY-1", 10)], "2026-12-12", new Set(["DEMO-PAY-1"]));
    expect(csv).toBe(H);
    expect(refusal(csv)).toBe("The file has no rows.");
  });
});

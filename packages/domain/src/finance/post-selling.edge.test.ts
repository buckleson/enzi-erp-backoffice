import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { LOYALTY_RULES } from "../sales/customer";
import type { CreditNote, TaxInvoice } from "../sales/invoice";
import type { PointEntry } from "../sales/loyalty";
import type { Order } from "../sales/order";
import type { Sale, Tender } from "../sales/pos-sale";
import type { TillSession } from "../sales/till";
import type { Book } from "./books";
import { validateJournal, type NewJournal } from "./journal";
import {
  postCreditIssueWithoutNote,
  postCreditNote,
  postDeposit,
  postPoints,
  postPosInvoice,
  postSettlementRow,
  postTillClose,
  postWebInvoice,
  postWebPayment,
  type Posting,
  type SettlementRow,
} from "./post-selling";

let tz: string | undefined;
beforeAll(() => {
  tz = process.env.TZ;
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (tz === undefined) delete process.env.TZ;
  else process.env.TZ = tz;
});

const book: Book = { companyId: "co-in", currency: "INR", fiscalStartMonth: 4, status: "active", settings: [] };
type Sourced = NewJournal & { source: Exclude<NewJournal["source"], "manual"> };
const draftOf = (p: Posting | undefined): Sourced => {
  if (!p || !("draft" in p)) throw new Error(`expected a draft, got ${JSON.stringify(p)}`);
  const d = p.draft;
  expect(validateJournal(d, book)).toBeUndefined();
  expect(d.companyId).toBe("co-in");
  if (d.source === "manual") throw new Error("expected a sourced draft");
  return { ...d, source: d.source };
};
const refusal = (p: Posting | undefined): string | undefined => (p && "refusal" in p ? p.refusal : undefined);
const amounts = (d: NewJournal): string[] => d.lines.map((l) => `${l.account}:${(l.debit || -l.credit) / 100}`);
const accounts = (d: NewJournal): string[] => d.lines.map((l) => l.account);

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
};

type Totals = TaxInvoice["totals"];
const intra: Totals = { taxable: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180 };
const inter: Totals = { taxable: 1000, cgst: 0, sgst: 0, igst: 180, total: 1180 };
const inv = (totals: Totals = intra, over: Partial<TaxInvoice> = {}): TaxInvoice => ({
  id: "inv-1",
  number: "IN/2627/0001",
  date: "2026-11-05",
  supplierGstin: "27AAAAA0000A1Z5",
  supplierAddress: "x",
  recipient: { name: "A", address: "x" },
  placeOfSupply: { name: "Maharashtra", stateCode: "27" },
  lines: [{ description: "Kurta", hsn: "6104", qty: 1, taxable: totals.taxable, rate: 18, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, total: totals.total }],
  totals,
  ...over,
});
const sale = (tenders: Tender[], changeGiven = 0): Sale => ({
  id: "s1",
  number: "S1",
  storeId: "st",
  sessionId: "ses",
  at: "2026-11-05T10:00:00Z",
  lines: [],
  tenders,
  changeGiven,
});

describe("postPosInvoice edges", () => {
  it("IGST-only invoice posts 2220 and no CGST/SGST lines", () => {
    const d = draftOf(postPosInvoice(inv(inter), sale([{ method: "card", amount: 1180 }])));
    expect(amounts(d)).toEqual(["1130:1180", "4000:-1000", "2220:-180"]);
  });
  it("zero-rated invoice drops every GST line", () => {
    const t = { taxable: 500, cgst: 0, sgst: 0, igst: 0, total: 500 };
    expect(amounts(draftOf(postPosInvoice(inv(t), sale([{ method: "cash", amount: 500 }]))))).toEqual(["1120:500", "4000:-500"]);
  });
  it("UPI-only sale goes to 1130 with no cash line", () => {
    const d = draftOf(postPosInvoice(inv(), sale([{ method: "upi", amount: 1180 }])));
    expect(accounts(d)).toEqual(["1130", "4000", "2200", "2210"]);
  });
  it("store-credit-only sale debits 2400 only", () => {
    const d = draftOf(postPosInvoice(inv(), sale([{ method: "store-credit", amount: 1180 }])));
    expect(amounts(d)).toEqual(["2400:1180", "4000:-1000", "2200:-90", "2210:-90"]);
  });
  it("points-only sale debits 2410 only", () => {
    expect(accounts(draftOf(postPosInvoice(inv(), sale([{ method: "points", amount: 1180 }]))))).toEqual(["2410", "4000", "2200", "2210"]);
  });
  it("cash with change posts cash net of change", () => {
    expect(amounts(draftOf(postPosInvoice(inv(), sale([{ method: "cash", amount: 2000 }], 820))))[0]).toBe("1120:1180");
  });
  it("cash fully returned as change leaves no 1120 line", () => {
    const d = draftOf(postPosInvoice(inv(), sale([{ method: "cash", amount: 100 }, { method: "card", amount: 1180 }], 100)));
    expect(accounts(d)).not.toContain("1120");
  });
  it("change larger than cash is refused (change comes only from cash)", () => {
    const r = refusal(postPosInvoice(inv(), sale([{ method: "cash", amount: 10 }, { method: "card", amount: 1200 }], 30)));
    expect(r).toBeDefined();
  });
  it("several tenders of one method add up", () => {
    const d = draftOf(postPosInvoice(inv(), sale([{ method: "card", amount: 500 }, { method: "upi", amount: 380 }, { method: "card", amount: 300 }])));
    expect(amounts(d)[0]).toBe("1130:1180");
  });
  it.each([1179.99, 1180.01])("tenders of %s against 1180 are refused (1 paisa off)", (amt) => {
    expect(refusal(postPosInvoice(inv(), sale([{ method: "cash", amount: amt }])))).toMatch(/not the invoice total/);
  });
  it("float tender sums do not break paise equality (0.1 + 0.2 = 0.3)", () => {
    const t = { taxable: 0.3, cgst: 0, sgst: 0, igst: 0, total: 0.3 };
    expect(amounts(draftOf(postPosInvoice(inv(t), sale([{ method: "cash", amount: 0.1 }, { method: "card", amount: 0.2 }]))))).toEqual(["1120:0.1", "1130:0.2", "4000:-0.3"]);
  });
  it("a tender of 99.995 rounds half up to 100.00", () => {
    const t = { taxable: 100, cgst: 0, sgst: 0, igst: 0, total: 100 };
    expect(amounts(draftOf(postPosInvoice(inv(t), sale([{ method: "cash", amount: 99.995 }]))))).toEqual(["1120:100", "4000:-100"]);
  });
  it("invoice whose taxable + GST is not its total is refused, not posted unbalanced", () => {
    const t = { taxable: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180.01 };
    expect(refusal(postPosInvoice(inv(t), sale([{ method: "cash", amount: 1180.01 }])))).toMatch(/does not balance/);
  });
  it("no tenders against a non-zero invoice is refused", () => {
    expect(refusal(postPosInvoice(inv(), sale([])))).toMatch(/not the invoice total/);
  });
  it("uses the invoice date and the pos-invoice key; inputs are not mutated", () => {
    const i = deepFreeze(inv());
    const s = deepFreeze(sale([{ method: "cash", amount: 1200 }], 20));
    const before = JSON.stringify([i, s]);
    const d = draftOf(postPosInvoice(i, s));
    expect(d.date).toBe("2026-11-05");
    expect(d.source.key).toBe("pos-invoice:inv-1");
    expect(JSON.stringify([i, s])).toBe(before);
  });
});

const order = (payment: Partial<Order["payment"]>, id = "o1"): Order =>
  ({ id, number: "ENZ-100001", payment: { method: "upi", gatewayRef: "DEMO-PAY-1", paidAt: "2026-11-02T09:00:00Z", amount: 0, storeCredit: 0, points: 0, ...payment } }) as unknown as Order;

describe("web edges", () => {
  it("gateway-only payment has just 1140 and 2300", () => {
    expect(amounts(draftOf(postWebPayment(order({ amount: 1180 }))))).toEqual(["1140:1180", "2300:-1180"]);
  });
  it("store-credit-only payment has no 1140 line", () => {
    expect(amounts(draftOf(postWebPayment(order({ storeCredit: 1180 }))))).toEqual(["2400:1180", "2300:-1180"]);
  });
  it("points are valued at LOYALTY_RULES.pointValue", () => {
    const d = draftOf(postWebPayment(order({ amount: 100, points: 37 })));
    expect(amounts(d)).toEqual(["1140:100", `2410:${37 * LOYALTY_RULES.pointValue}`, `2300:-${100 + 37 * LOYALTY_RULES.pointValue}`]);
  });
  it("a payment of nothing gives no draft", () => {
    expect(refusal(postWebPayment(order({})))).toBeDefined();
  });
  it("paid just after IST midnight (previous UTC day) posts on the IST day", () => {
    expect(draftOf(postWebPayment(order({ amount: 1, paidAt: "2026-11-04T18:31:00Z" }))).date).toBe("2026-11-05");
  });
  it("paid late IST evening stays on that IST day", () => {
    expect(draftOf(postWebPayment(order({ amount: 1, paidAt: "2026-11-05T18:29:00Z" }))).date).toBe("2026-11-05");
  });
  it("web invoice with IGST only credits 4010 and 2220", () => {
    const d = draftOf(postWebInvoice(inv(inter)));
    expect(amounts(d)).toEqual(["2300:1180", "4010:-1000", "2220:-180"]);
    expect(d.source.key).toBe("web-invoice:inv-1");
  });
  it("web payment key and immutability", () => {
    const o = deepFreeze(order({ amount: 5 }));
    expect(draftOf(postWebPayment(o)).source.key).toBe("web-payment:o1");
  });
});

const note = (totals: Totals = intra): CreditNote => ({ ...inv(totals, { id: "cn-1", number: "CN/1" }), originalInvoiceNumber: "IN/1", originalInvoiceDate: "2026-11-01" }) as CreditNote;

describe("postCreditNote edges", () => {
  it("credit only, no points restored: no 2410 line", () => {
    expect(amounts(draftOf(postCreditNote(note(), 1180, 0)))).toEqual(["4050:1000", "2200:90", "2210:90", "2400:-1180"]);
  });
  it("points only, valued at pointValue", () => {
    const pts = 1180 / LOYALTY_RULES.pointValue;
    expect(amounts(draftOf(postCreditNote(note(), 0, pts)))).toEqual(["4050:1000", "2200:90", "2210:90", "2410:-1180"]);
  });
  it("IGST note reverses 2220", () => {
    expect(amounts(draftOf(postCreditNote(note(inter), 1000, 180)))).toEqual(["4050:1000", "2220:180", "2400:-1000", "2410:-180"]);
  });
  it.each([1180.01, 1179.99])("credit %s against a 1180 note is refused", (c) => {
    expect(refusal(postCreditNote(note(), c, 0))).toMatch(/does not balance/);
  });
  it("uses the note date and key credit-note:<id>", () => {
    const d = draftOf(postCreditNote(deepFreeze(note()), 1100, 80));
    expect(d.date).toBe("2026-11-05");
    expect(d.source.key).toBe("credit-note:cn-1");
  });
});

describe("postCreditIssueWithoutNote edges", () => {
  it("refuses a reverse entry", () => {
    expect(refusal(postCreditIssueWithoutNote({ at: "2026-11-06", customerId: "c", kind: "reverse", amount: 5, ref: "x" }))).toMatch(/only an issue/);
  });
  it("a timestamp just after IST midnight posts on the IST day", () => {
    const d = draftOf(postCreditIssueWithoutNote({ at: "2026-11-05T18:35:00Z", customerId: "c", kind: "issue", amount: 12.34, ref: "RTO-1" }));
    expect(d.date).toBe("2026-11-06");
    expect(amounts(d)).toEqual(["2300:12.34", "2400:-12.34"]);
    expect(d.source.key).toBe("credit-issue:RTO-1");
  });
});

describe("postPoints edges", () => {
  const e = (kind: PointEntry["kind"], over: Partial<PointEntry> = {}): PointEntry => ({ at: "2026-11-05", customerId: "c", kind, points: 12, ref: "s1", ...over });
  it("earn and reverse of the same ref have distinct keys", () => {
    expect(draftOf(postPoints(e("earn"))).source.key).toBe("points:s1:earn");
    expect(draftOf(postPoints(e("reverse"))).source.key).toBe("points:s1:reverse");
  });
  it("value uses pointValue", () => {
    expect(amounts(draftOf(postPoints(e("earn", { points: 7 }))))).toEqual([`6000:${7 * LOYALTY_RULES.pointValue}`, `2410:-${7 * LOYALTY_RULES.pointValue}`]);
  });
  it("zero points gives no valid draft", () => {
    expect(refusal(postPoints(e("earn", { points: 0 })))).toBeDefined();
  });
  it("timestamp just after IST midnight posts on the IST day", () => {
    expect(draftOf(postPoints(e("earn", { at: "2026-11-30T18:40:00Z" }))).date).toBe("2026-12-01");
  });
});

describe("postTillClose edges", () => {
  const zero = { cash: 0, card: 0, upi: 0, "store-credit": 0, points: 0 };
  type A = Partial<typeof zero>;
  const ses = (counted: A, expected: A, over: Partial<TillSession> = {}): TillSession => ({
    id: "ses",
    storeId: "st",
    openedAt: "2026-11-05T03:00:00Z",
    openedBy: "u",
    float: 2000,
    status: "closed",
    closedAt: "2026-11-05T14:00:00Z",
    closedBy: "u",
    counted: { ...zero, ...counted },
    expected: { ...zero, ...expected },
    ...over,
  });
  it("cash over 50 and card short 50 net to no 6200 line", () => {
    const d = draftOf(postTillClose(ses({ cash: 6050, card: 250 }, { cash: 6000, card: 300 })));
    expect(amounts(d)).toEqual(["1110:4050", "1120:-4000", "1130:-50"]);
  });
  it("card over credits 6200 and debits 1130", () => {
    expect(amounts(draftOf(postTillClose(ses({ cash: 6000, card: 310 }, { cash: 6000, card: 300 }))))).toEqual(["1110:4000", "1130:10", "1120:-4000", "6200:-10"]);
  });
  it("UPI short goes against 1130 and debits 6200", () => {
    expect(amounts(draftOf(postTillClose(ses({ cash: 6000, upi: 90 }, { cash: 6000, upi: 100 }))))).toEqual(["1110:4000", "6200:10", "1120:-4000", "1130:-10"]);
  });
  it("UPI counted = expected (ADR-038 default) gives no 1130 or 6200 line", () => {
    expect(amounts(draftOf(postTillClose(ses({ cash: 6000, upi: 500 }, { cash: 6000, upi: 500 }))))).toEqual(["1110:4000", "1120:-4000"]);
  });
  it("cash and card both short net into one 6200 debit", () => {
    const d = draftOf(postTillClose(ses({ cash: 5990, card: 295 }, { cash: 6000, card: 300 })));
    expect(d.lines.filter((l) => l.account === "6200")).toEqual([{ account: "6200", debit: 1500, credit: 0 }]);
  });
  it("counted cash equal to the float drops the 1110 line and still validates", () => {
    expect(amounts(draftOf(postTillClose(ses({ cash: 2000 }, { cash: 2100 }))))).toEqual(["6200:100", "1120:-100"]);
  });
  it("a session with only the float and no sales gives no draft", () => {
    expect(postTillClose(ses({ cash: 2000 }, { cash: 2000 }))).toBeUndefined();
  });
  it("1 paisa over posts a 0.01 credit to 6200", () => {
    expect(amounts(draftOf(postTillClose(ses({ cash: 6000.25 }, { cash: 6000.24 }))))).toEqual(["1110:4000.25", "1120:-4000.24", "6200:-0.01"]);
  });
  it.each([
    ["counted", { cash: 1999.99 }, { cash: 6000 }],
    ["expected", { cash: 6000 }, { cash: 1999.99 }],
  ] as const)("%s cash below the float is refused", (_w, c, x) => {
    expect(refusal(postTillClose(ses(c, x)))).toMatch(/below the float/);
  });
  it("missing closedAt or expected is refused", () => {
    expect(refusal(postTillClose(ses({ cash: 6000 }, { cash: 6000 }, { closedAt: undefined })))).toMatch(/not closed/);
    expect(refusal(postTillClose({ ...ses({ cash: 6000 }, { cash: 6000 }), expected: undefined }))).toMatch(/not closed/);
  });
  it("an open session is refused even with counts present", () => {
    expect(refusal(postTillClose(ses({ cash: 6000 }, { cash: 6000 }, { status: "open" })))).toMatch(/not closed/);
  });
  it("closed just after IST midnight posts on the IST day; late evening on the same day", () => {
    expect(draftOf(postTillClose(ses({ cash: 6000 }, { cash: 6000 }, { closedAt: "2026-11-05T18:45:00Z" }))).date).toBe("2026-11-06");
    expect(draftOf(postTillClose(ses({ cash: 6000 }, { cash: 6000 }, { closedAt: "2026-11-05T17:00:00Z" }))).date).toBe("2026-11-05");
  });
  it("key till-close:<id>; frozen input untouched", () => {
    const s = deepFreeze(ses({ cash: 6000 }, { cash: 6000 }));
    expect(draftOf(postTillClose(s)).source.key).toBe("till-close:ses");
  });
});

describe("postDeposit edges", () => {
  it("paise amount, date and key", () => {
    const d = draftOf(postDeposit({ id: "DEP-9", storeId: "st", amount: 1234.56, on: "2026-11-06" }));
    expect(amounts(d)).toEqual(["1100:1234.56", "1110:-1234.56"]);
    expect(d.date).toBe("2026-11-06");
    expect(d.source.key).toBe("deposit:DEP-9");
  });
  it("zero deposit gives no draft", () => {
    expect(refusal(postDeposit({ id: "DEP-0", storeId: "st", amount: 0, on: "2026-11-06" }))).toBeDefined();
  });
});

describe("postSettlementRow edges", () => {
  const row = (over: Partial<SettlementRow> = {}): SettlementRow => ({ ref: "DEMO-PAY-1", gross: 1000, fee: 20, feeGst: 3.6, net: 976.4, payoutOn: "2026-11-08", ...over });
  it("fee 0 and fee GST 0 leaves 1100 against clearing", () => {
    expect(amounts(draftOf(postSettlementRow(row({ fee: 0, feeGst: 0, net: 1000 }), "1140")))).toEqual(["1100:1000", "1140:-1000"]);
  });
  it("fee with zero fee GST drops 1400", () => {
    expect(accounts(draftOf(postSettlementRow(row({ feeGst: 0, net: 980 }), "1130")))).toEqual(["1100", "6100", "1130"]);
  });
  it("till session ref clears 1130", () => {
    const d = draftOf(postSettlementRow(row({ ref: "ses-7" }), "1130"));
    expect(amounts(d).at(-1)).toBe("1130:-1000");
    expect(d.source.key).toBe("settlement:ses-7");
    expect(d.date).toBe("2026-11-08");
  });
  it.each([976.39, 976.41])("net %s (1 paisa off) is refused", (net) => {
    expect(refusal(postSettlementRow(row({ net }), "1140"))).toMatch(/not the gross/);
  });
  it("float paise sums (976.4 + 20 + 3.6) are compared in minor units", () => {
    expect(refusal(postSettlementRow(row({ gross: 100.3, fee: 0.1, feeGst: 0.2, net: 100 }), "1140"))).toBeUndefined();
  });
});

describe("source keys across functions", () => {
  it("the same id gives a distinct key per event type", () => {
    const id = "X1";
    const keys = [
      draftOf(postPosInvoice(inv(intra, { id }), sale([{ method: "cash", amount: 1180 }]))),
      draftOf(postWebPayment(order({ amount: 1 }, id))),
      draftOf(postWebInvoice(inv(intra, { id }))),
      draftOf(postCreditNote({ ...note(), id }, 1180, 0)),
      draftOf(postCreditIssueWithoutNote({ at: "2026-11-06", customerId: "c", kind: "issue", amount: 1, ref: id })),
      draftOf(postPoints({ at: "2026-11-05", customerId: "c", kind: "earn", points: 1, ref: id })),
      draftOf(postTillClose({ id, storeId: "st", openedAt: "2026-11-05T03:00:00Z", openedBy: "u", float: 0, status: "closed", closedAt: "2026-11-05T14:00:00Z", closedBy: "u", counted: { cash: 1, card: 0, upi: 0, "store-credit": 0, points: 0 }, expected: { cash: 1, card: 0, upi: 0, "store-credit": 0, points: 0 } })),
      draftOf(postDeposit({ id, storeId: "st", amount: 1, on: "2026-11-06" })),
      draftOf(postSettlementRow({ ref: id, gross: 1, fee: 0, feeGst: 0, net: 1, payoutOn: "2026-11-08" }, "1140")),
    ].map((d) => d.source.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(["pos-invoice:X1", "web-payment:X1", "web-invoice:X1", "credit-note:X1", "credit-issue:X1", "points:X1:earn", "till-close:X1", "deposit:X1", "settlement:X1"]);
  });
});

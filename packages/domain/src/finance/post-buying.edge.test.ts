import { describe, expect, it } from "vitest";

import type { PurchaseOrder } from "../procurement/purchase-order";
import type { Receipt } from "../procurement/receipt";
import type { ReturnNote } from "../procurement/return-note";
import { matchInvoice, type SupplierInvoice } from "../procurement/supplier-invoice";
import type { Book } from "./books";
import { validateJournal } from "./journal";
import type { LandedCost } from "./landed-cost";
import { convertUnits, type RateRow } from "./money";
import { postDebitNote, postLandedCost, postPayment, postReceipt, postSupplierInvoice, type JournalDraft, type PostResult } from "./post-buying";

type Igst = "placeholder" | "true" | "false";
const book = (companyId: string, currency: string, igst: Igst = "placeholder"): Book => ({
  companyId,
  currency,
  fiscalStartMonth: 4,
  status: "active",
  settings: [{ key: "importIgstRecoverable", value: igst !== "false", status: igst === "placeholder" ? "placeholder" : "confirmed" }],
});
const books = [book("co-sg", "SGD"), book("co-in", "INR")];
const rates: RateRow[] = [
  { from: "USD", to: "SGD", date: "2026-11-01", rate: 1.3 },
  { from: "USD", to: "SGD", date: "2026-11-20", rate: 1.4 },
  { from: "INR", to: "SGD", date: "2026-11-01", rate: 0.016 },
  { from: "USD", to: "INR", date: "2026-11-01", rate: 83 },
  { from: "SGD", to: "INR", date: "2026-11-01", rate: 62 },
];
const env = { rates, books };
const garments = new Set(["g1"]);

const po = (over: Partial<PurchaseOrder> = {}): PurchaseOrder =>
  ({
    id: "po1", number: "PO-1", companyId: "co-sg", currency: "USD", fxRate: 83,
    lines: [{ id: "l1", materialId: "m1", qty: 100, uom: "m", rate: 10, taxPct: 9, tolerancePct: 0, receivedQty: 100, invoicedQty: 0, dueDate: "2026-12-01" }],
    charges: { freight: 0, insurance: 0, duty: 0, other: 0 },
    ...over,
  }) as PurchaseOrder;
const receipt = (over: Partial<Receipt> = {}): Receipt =>
  ({ id: "r1", number: "GRN-1", status: "posted", poId: "po1", receivedOn: "2026-11-01", lines: [{ poLineId: "l1", materialId: "m1", uom: "m", qty: 100, qc: "passed" }], ...over }) as Receipt;
const invoice = (over: Partial<SupplierInvoice> = {}): SupplierInvoice =>
  ({ id: "i1", number: "INV-1", poId: "po1", status: "approved", invoiceDate: "2026-11-20", dueDate: "2026-12-20", lines: [{ poLineId: "l1", materialId: "m1", uom: "m", qty: 100, rate: 10 }], ...over }) as SupplierInvoice;
const note = (over: Partial<ReturnNote> = {}): ReturnNote =>
  ({
    id: "n1", number: "DN-1", type: "debit-note", status: "acknowledged", currency: "USD", fxRate: 83, poId: "po1",
    lines: [{ poLineId: "l1", materialId: "m1", description: "short", qty: 10, uom: "m", rate: 10, taxPct: 9 }],
    ...over,
  }) as ReturnNote;
type Charge = LandedCost["charges"][number];
const lc = (charges: Charge[], over: Partial<LandedCost> = {}): LandedCost => ({ id: "lc1", number: "LC-1", status: "posted", charges, ...over }) as LandedCost;
const c = (kind: Charge["kind"], amount: number, payerCompanyId: string, currency = "INR"): Charge => ({ kind, amount, currency, payerCompanyId });

const drafts = (r: PostResult): JournalDraft[] => {
  if ("refusal" in r) throw new Error(r.refusal);
  return r.drafts;
};
const refusal = (r: PostResult): string => {
  if (!("refusal" in r)) throw new Error("expected a refusal");
  return r.refusal;
};
const sum = (d: JournalDraft, side: "debit" | "credit", account?: string) => d.lines.filter((l) => !account || l.account === account).reduce((s, l) => s + l[side], 0);
const has = (d: JournalDraft, account: string) => d.lines.some((l) => l.account === account);
/** Every happy-path draft: valid in its book, has a company and a source key. */
const valid = (ds: JournalDraft[], bs: readonly Book[] = books) =>
  ds.forEach((d) => {
    const b = bs.find((x) => x.companyId === d.companyId);
    expect(b).toBeDefined();
    expect(validateJournal(d, b!)).toBeUndefined();
    expect(d.source.key.startsWith(`${d.source.type}:${d.source.id}`)).toBe(true);
  });

describe("postReceipt edges", () => {
  const run = (rc: Receipt, p = po(), rs = rates) => postReceipt({ rates: rs, books, receipt: rc, po: p, garmentIds: garments });

  it("uses the rate on the exact receipt date, and the latest before otherwise", () => {
    expect(sum(drafts(run(receipt({ receivedOn: "2026-11-20" })))[0]!, "credit", "2100")).toBe(140000);
    expect(sum(drafts(run(receipt({ receivedOn: "2026-11-19" })))[0]!, "credit", "2100")).toBe(130000);
  });
  it("refuses a receipt dated before any rate, naming pair and date", () => {
    expect(refusal(run(receipt({ receivedOn: "2026-10-31" })))).toBe("Add the USD→SGD rate for 2026-10-31");
  });
  it("INR PO in the IN book needs no rate and books qty x rate", () => {
    const [d] = drafts(run(receipt(), po({ companyId: "co-in", currency: "INR" }), []));
    expect(d!.companyId).toBe("co-in");
    expect(sum(d!, "debit", "1310")).toBe(100000);
    expect(sum(d!, "credit", "2100")).toBe(100000);
    valid([d!]);
  });
  it("values at the PO net rate after discount", () => {
    const p = po({ lines: [{ ...po().lines[0]!, discountPct: 10 }] });
    const [d] = drafts(run(receipt(), p));
    expect(sum(d!, "debit", "1310")).toBe(117000);
    expect(d!.lines.find((l) => l.account === "2100")!.fx).toEqual({ currency: "USD", amount: 90000 });
  });
  it("skips zero-qty lines and unknown PO lines; all zero gives no draft", () => {
    const rc = receipt({ lines: [
      { poLineId: "l1", materialId: "m1", uom: "m", qty: 5, qc: "passed" },
      { poLineId: "l1", materialId: "m1", uom: "m", qty: 0, qc: "passed" },
      { poLineId: "nope", materialId: "m1", uom: "m", qty: 5, qc: "passed" },
    ] } as Partial<Receipt>);
    const [d] = drafts(run(rc));
    expect(d!.lines).toHaveLength(2);
    expect(drafts(run(receipt({ lines: [{ poLineId: "nope", materialId: "m1", uom: "m", qty: 5, qc: "passed" }] } as Partial<Receipt>)))).toEqual([]);
  });
  it("garments in the SG book go to 1320, materials to 1310, in one draft", () => {
    const rc = receipt({ lines: [
      { poLineId: "l1", materialId: "g1", uom: "pcs", qty: 1, qc: "passed" },
      { poLineId: "l1", materialId: "m1", uom: "m", qty: 1, qc: "passed" },
    ] } as Partial<Receipt>);
    const [d] = drafts(run(rc));
    expect(sum(d!, "debit", "1320")).toBe(1300);
    expect(sum(d!, "debit", "1310")).toBe(1300);
    valid([d!]);
  });
  it("refuses an unposted receipt and a company without a book", () => {
    expect(refusal(run(receipt({ status: "draft" })))).toMatch(/not posted/);
    expect(refusal(run(receipt(), po({ companyId: "co-xx" })))).toMatch(/co-xx/);
  });
});

describe("postSupplierInvoice edges", () => {
  const run = (inv = invoice(), p = po(), rcs: Receipt[] = [receipt()], rs: RateRow[] = rates, others: SupplierInvoice[] = []) =>
    postSupplierInvoice({ rates: rs, books, invoice: inv, po: p, match: matchInvoice(p, inv, others), receipts: rcs });
  const line = (qty: number, rate: number) => ({ poLineId: "l1", materialId: "m1", uom: "m" as const, qty, rate });

  it("price lower than PO credits 5100 (single currency, no drift)", () => {
    const p = po({ currency: "SGD" });
    const [d] = drafts(run(invoice({ lines: [line(100, 9)] }), p));
    expect(sum(d!, "debit", "2100")).toBe(100000);
    expect(sum(d!, "debit", "1400")).toBe(8100);
    expect(sum(d!, "credit", "5100")).toBe(10000);
    expect(sum(d!, "debit", "5100")).toBe(0);
    expect(sum(d!, "credit", "2000")).toBe(98100);
    expect(has(d!, "4900") || has(d!, "6900")).toBe(false);
    valid([d!]);
  });
  it("price higher and rate fell: Dr 5100 and Cr 4900 together", () => {
    const rs = [...rates, { from: "USD", to: "SGD", date: "2026-11-22", rate: 1.2 }];
    const [d] = drafts(run(invoice({ invoiceDate: "2026-11-25", lines: [line(100, 11)] }), po(), [receipt()], rs));
    expect(sum(d!, "debit", "2100")).toBe(130000);
    expect(sum(d!, "debit", "1400")).toBe(11880);
    expect(sum(d!, "debit", "5100")).toBe(12000);
    expect(sum(d!, "credit", "4900")).toBe(10000);
    expect(d!.lines.find((l) => l.account === "2000")).toMatchObject({ credit: 143880, fx: { currency: "USD", amount: 119900 } });
    valid([d!]);
  });
  it("invoice on the receipt-rate date has no drift line", () => {
    const [d] = drafts(run(invoice({ invoiceDate: "2026-11-19" })));
    expect(has(d!, "4900") || has(d!, "6900") || has(d!, "5100")).toBe(false);
    valid([d!]);
  });
  it("over-billed qty clears only what GRNI holds and puts the excess on 5100", () => {
    const p = po({ currency: "SGD" });
    const [d] = drafts(run(invoice({ lines: [line(120, 10)] }), p));
    expect(sum(d!, "debit", "2100")).toBe(100000);
    expect(sum(d!, "debit", "5100")).toBe(20000);
    expect(sum(d!, "credit", "2000")).toBe(130800);
    valid([d!]);
  });
  it("two part invoices clear GRNI exactly", () => {
    const p = po({ lines: [{ ...po().lines[0]!, qty: 3, receivedQty: 3, rate: 10 / 3 }] });
    const rc = receipt({ lines: [{ poLineId: "l1", materialId: "m1", uom: "m", qty: 3, qc: "passed" }] } as Partial<Receipt>);
    const i1 = invoice({ id: "i1", lines: [line(1, 3.33)] });
    const i2 = invoice({ id: "i2", lines: [line(2, 3.33)] });
    const cleared = [i1, i2].map((i) => drafts(run(i, p, [rc], rates, [i1, i2]))[0]!);
    cleared.forEach((d) => valid([d]));
    expect(cleared.reduce((s, d) => s + sum(d, "debit", "2100"), 0)).toBe(1300);
  });
  it("three part invoices leave a GRNI residue of at most a few minor units", () => {
    const p = po({ lines: [{ ...po().lines[0]!, qty: 3, receivedQty: 3, rate: 10 / 3 }] });
    const rc = receipt({ lines: [{ poLineId: "l1", materialId: "m1", uom: "m", qty: 3, qc: "passed" }] } as Partial<Receipt>);
    const invs = ["i1", "i2", "i3"].map((id) => invoice({ id, lines: [line(1, 3.33)] }));
    const ds = invs.map((i) => drafts(run(i, p, [rc], rates, invs))[0]!);
    ds.forEach((d) => valid([d]));
    const residue = 1300 - ds.reduce((s, d) => s + sum(d, "debit", "2100"), 0);
    expect(Math.abs(residue)).toBeLessThanOrEqual(3);
  });
  it("ignores unposted receipts and receipts of another PO when valuing GRNI", () => {
    const p = po({ currency: "SGD" });
    const other = receipt({ id: "r2", poId: "po2" });
    const draftRc = receipt({ id: "r3", status: "draft" });
    const [d] = drafts(run(invoice(), p, [receipt(), other, draftRc]));
    expect(sum(d!, "debit", "2100")).toBe(100000);
  });
  it("IN PO in USD: both drafts balance; SG owes the IN total at INR→SGD", () => {
    const p = po({ companyId: "co-in" });
    const ds = drafts(run(invoice(), p));
    expect(ds.map((d) => d.companyId)).toEqual(["co-in", "co-sg"]);
    const [inD, sgD] = ds;
    const total = sum(inD!, "credit", "2500");
    expect(total).toBe(9047000);
    expect(sum(inD!, "debit", "2100")).toBe(8300000);
    expect(has(inD!, "2000")).toBe(false);
    expect(sum(sgD!, "debit", "1250")).toBe(convertUnits(total, 0.016));
    expect(sgD!.lines.find((l) => l.account === "2000")).toMatchObject({ credit: convertUnits(total, 0.016), fx: { currency: "INR", amount: total } });
    valid(ds);
  });
  it("IN PO uses the inverse SGD→INR rate when INR→SGD is missing", () => {
    const rs = rates.filter((r) => !(r.from === "INR" && r.to === "SGD"));
    const ds = drafts(run(invoice(), po({ companyId: "co-in", currency: "INR" }), [receipt()], rs));
    const total = sum(ds[0]!, "credit", "2500");
    expect(total).toBe(109000);
    expect(Math.abs(sum(ds[1]!, "credit", "2000") - total / 62)).toBeLessThanOrEqual(1);
    valid(ds);
  });
  it("IN PO with no INR/SGD rate either way is refused, naming pair and date", () => {
    const rs = rates.filter((r) => !(r.from === "INR" && r.to === "SGD") && !(r.from === "SGD" && r.to === "INR"));
    expect(refusal(run(invoice(), po({ companyId: "co-in", currency: "INR" }), [receipt()], rs))).toBe("Add the INR→SGD rate for 2026-11-20");
  });
  it("refuses a missing receipt-date rate while valuing GRNI", () => {
    const rs = rates.filter((r) => r.date !== "2026-11-01");
    expect(refusal(run(invoice(), po(), [receipt()], rs))).toBe("Add the USD→SGD rate for 2026-11-01");
  });
  it("refuses every non-approved status", () => {
    for (const status of ["draft", "matched", "difference", "on-hold"] as const) expect(refusal(run(invoice({ status })))).toMatch(/not approved/);
  });
  it("refuses a match from another invoice and gives no draft for a zero invoice", () => {
    const inv = invoice();
    const wrong = matchInvoice(po(), invoice({ lines: [line(1, 1), line(1, 1)] }));
    expect("refusal" in postSupplierInvoice({ ...env, invoice: inv, po: po(), match: wrong, receipts: [receipt()] })).toBe(true);
    expect(drafts(run(invoice({ lines: [line(0, 10)] })))).toEqual([]);
  });
  it("tax 0 drops the 1400 line", () => {
    const p = po({ currency: "SGD", lines: [{ ...po().lines[0]!, taxPct: 0 }] });
    const [d] = drafts(run(invoice(), p));
    expect(has(d!, "1400")).toBe(false);
    valid([d!]);
  });
});

describe("postDebitNote edges", () => {
  const run = (n: ReturnNote, p = po(), date = "2026-11-20", rs = rates) => postDebitNote({ rates: rs, books, note: n, po: p, date, garmentIds: garments });

  it("a 'Late delivery penalty' line tied to a PO line is not a penalty (5100)", () => {
    const n = note({ lines: [{ poLineId: "l1", description: "Late delivery penalty: 1 day", qty: 1, uom: "pcs", rate: 50, taxPct: 0 }] } as Partial<ReturnNote>);
    const [d] = drafts(run(n));
    expect(sum(d!, "credit", "5100")).toBe(7000);
    expect(has(d!, "4200")).toBe(false);
  });
  it("a free line with another description goes to 5100; penalty lines to 4200", () => {
    const n = note({ lines: [
      { description: "Rework charge", qty: 1, uom: "pcs", rate: 20, taxPct: 0 },
      { description: "Late delivery penalty: 3 days", qty: 1, uom: "pcs", rate: 30, taxPct: 0 },
    ] } as Partial<ReturnNote>);
    const [d] = drafts(run(n));
    expect(sum(d!, "credit", "5100")).toBe(2800);
    expect(sum(d!, "credit", "4200")).toBe(4200);
    expect(sum(d!, "debit", "2000")).toBe(7000);
    valid([d!]);
  });
  it("tax 0 lines leave no 1400 line", () => {
    const [d] = drafts(run(note({ lines: [{ poLineId: "l1", materialId: "m1", description: "x", qty: 1, uom: "m", rate: 10, taxPct: 0 }] } as Partial<ReturnNote>)));
    expect(has(d!, "1400")).toBe(false);
    expect(d!.lines).toHaveLength(2);
  });
  it("SG goods return: material to 1310, garment to 1320, tax to 1400", () => {
    const n = note({ type: "goods-return", currency: "SGD", lines: [
      { poLineId: "l1", materialId: "m1", description: "a", qty: 1, uom: "m", rate: 10, taxPct: 9 },
      { poLineId: "l1", materialId: "g1", description: "b", qty: 1, uom: "pcs", rate: 20, taxPct: 0 },
    ] } as Partial<ReturnNote>);
    const [d] = drafts(run(n));
    expect(sum(d!, "credit", "1310")).toBe(1000);
    expect(sum(d!, "credit", "1320")).toBe(2000);
    expect(sum(d!, "credit", "1400")).toBe(90);
    expect(sum(d!, "debit", "2000")).toBe(3090);
    valid([d!]);
  });
  it("credits always add up to the AP debit after conversion rounding", () => {
    const rs = [...rates, { from: "USD", to: "SGD", date: "2026-11-21", rate: 1.3333 }];
    const n = note({ lines: [
      { poLineId: "l1", materialId: "m1", description: "a", qty: 1, uom: "m", rate: 0.07, taxPct: 9 },
      { description: "Late delivery penalty: 1 day", qty: 1, uom: "pcs", rate: 0.05, taxPct: 0 },
      { description: "Other", qty: 1, uom: "pcs", rate: 0.11, taxPct: 18 },
    ] } as Partial<ReturnNote>);
    const [d] = drafts(run(n, po(), "2026-11-21", rs));
    expect(sum(d!, "credit")).toBe(sum(d!, "debit", "2000"));
    valid([d!]);
  });
  it("IN PO in USD mirrors through IC with both drafts balanced", () => {
    const ds = drafts(run(note(), po({ companyId: "co-in" })));
    expect(ds.map((d) => [d.companyId, d.source.key])).toEqual([["co-in", "debit-note:n1:in"], ["co-sg", "debit-note:n1:sg"]]);
    const [inD, sgD] = ds;
    expect(sum(inD!, "debit", "2500")).toBe(904700);
    expect(inD!.lines.find((l) => l.account === "2500")!.fx).toEqual({ currency: "USD", amount: 10900 });
    expect(sum(inD!, "credit", "5100")).toBe(830000);
    expect(sum(inD!, "credit", "1400")).toBe(74700);
    expect(sum(sgD!, "debit", "2000")).toBe(convertUnits(904700, 0.016));
    expect(sum(sgD!, "credit", "1250")).toBe(convertUnits(904700, 0.016));
    valid(ds);
  });
  it("a settled note still posts; a raised note and a credit-note request do not", () => {
    expect(drafts(run(note({ status: "settled" })))).toHaveLength(1);
    expect(refusal(run(note({ status: "raised" })))).toMatch(/not acknowledged/);
    expect(refusal(run(note({ type: "credit-note-request" })))).toMatch(/credit note request/);
    expect(refusal(run(note({ type: "credit-note-request", status: "raised" })))).toMatch(/credit note request/);
  });
  it("zero note gives no draft; missing rate is refused with pair and date", () => {
    expect(drafts(run(note({ lines: [{ poLineId: "l1", materialId: "m1", description: "x", qty: 0, uom: "m", rate: 10, taxPct: 9 }] } as Partial<ReturnNote>)))).toEqual([]);
    expect(refusal(run(note({ currency: "EUR" })))).toBe("Add the EUR→SGD rate for 2026-11-20");
    expect(refusal(run(note(), po(), "2026-10-15"))).toBe("Add the USD→SGD rate for 2026-10-15");
  });
});

describe("postPayment edges", () => {
  const pay = (over: Partial<Parameters<typeof postPayment>[0]> = {}) =>
    postPayment({ ...env, runId: "run1", supplierId: "s1", payDate: "2026-11-25", currency: "USD", amount: 1000, bookedMinor: 130000, ...over });

  it("rate on the exact pay date; equal value has no FX line", () => {
    const [d] = drafts(pay({ payDate: "2026-11-20", bookedMinor: 140000 }));
    expect(d!.lines).toHaveLength(2);
    expect(has(d!, "4900") || has(d!, "6900")).toBe(false);
    valid([d!]);
  });
  it("the day before the new rate uses the latest earlier rate", () => {
    const [d] = drafts(pay({ payDate: "2026-11-19", bookedMinor: 120000 }));
    expect(sum(d!, "credit", "1100")).toBe(130000);
    expect(sum(d!, "debit", "6900")).toBe(10000);
    valid([d!]);
  });
  it("gain goes to 4900 as a credit; loss to 6900 as a debit; one minor unit each side", () => {
    const gain = drafts(pay({ bookedMinor: 140001 }))[0]!;
    expect(gain.lines.find((l) => l.account === "4900")).toMatchObject({ credit: 1, debit: 0 });
    const loss = drafts(pay({ bookedMinor: 139999 }))[0]!;
    expect(loss.lines.find((l) => l.account === "6900")).toMatchObject({ debit: 1, credit: 0 });
    valid([gain, loss]);
  });
  it("book currency ignores bookedMinor", () => {
    const [d] = drafts(pay({ currency: "SGD", bookedMinor: 999 }));
    expect(d!.lines).toEqual([
      { account: "2000", debit: 100000, credit: 0 },
      { account: "1100", debit: 0, credit: 100000 },
    ]);
  });
  it("foreign payment without bookedMinor is refused, before any rate lookup", () => {
    expect("refusal" in pay({ bookedMinor: undefined })).toBe(true);
    expect("refusal" in pay({ currency: "EUR", bookedMinor: undefined })).toBe(true);
  });
  it("INR payment from Singapore converts at INR→SGD", () => {
    const [d] = drafts(pay({ currency: "INR", amount: 100000, bookedMinor: 150000 }));
    expect(sum(d!, "credit", "1100")).toBe(160000);
    expect(sum(d!, "debit", "6900")).toBe(10000);
    expect(d!.lines.find((l) => l.account === "1100")!.fx).toEqual({ currency: "INR", amount: 10000000 });
    valid([d!]);
  });
  it("zero amount gives no draft; pay date before any rate is refused; no SG book is refused", () => {
    expect(drafts(pay({ amount: 0 }))).toEqual([]);
    expect(refusal(pay({ payDate: "2026-10-01" }))).toBe("Add the USD→SGD rate for 2026-10-01");
    expect("refusal" in postPayment({ rates, books: [book("co-in", "INR")], runId: "r", supplierId: "s", payDate: "2026-11-25", currency: "SGD", amount: 1 })).toBe(true);
  });
  it("one draft per supplier, keyed by run and supplier", () => {
    expect(drafts(pay({ supplierId: "s2" }))[0]!.source).toEqual({ type: "payment", id: "run1", key: "payment:run1:s2" });
  });
});

describe("postLandedCost edges", () => {
  const run = (l: LandedCost, bs: readonly Book[] = books, date = "2026-11-02") => postLandedCost({ rates, books: bs, lc: l, date });

  it("two payers, charges in two currencies: two drafts, fx only on foreign credits", () => {
    const ds = drafts(run(lc([c("freight", 500, "co-sg", "USD"), c("insurance", 100000, "co-sg", "INR"), c("duty", 1000, "co-in", "USD"), c("other", 2000, "co-in", "INR")])));
    expect(ds.map((d) => d.companyId)).toEqual(["co-sg", "co-in"]);
    const [sg, inD] = ds;
    expect(sum(sg!, "debit", "1320")).toBe(650 + 1600);
    expect(sum(sg!, "credit", "2150")).toBe(2250);
    expect(sg!.lines.filter((l) => l.credit > 0).map((l) => l.fx)).toEqual([{ currency: "USD", amount: 500 }, { currency: "INR", amount: 100000 }]);
    expect(sum(inD!, "debit", "1300")).toBe(83000 + 2000);
    expect(inD!.lines.find((l) => l.account === "2160")).toMatchObject({ credit: 83000, fx: { currency: "USD", amount: 1000 } });
    expect(inD!.lines.find((l) => l.account === "2150")!.fx).toBeUndefined();
    expect(has(sg!, "1300") || has(inD!, "1320")).toBe(false);
    valid(ds);
  });
  it("import IGST, setting placeholder: 1410 and the draft flagged", () => {
    const [d] = drafts(run(lc([c("import-igst", 1600, "co-in")])));
    expect(sum(d!, "debit", "1410")).toBe(1600);
    expect(sum(d!, "credit", "2160")).toBe(1600);
    expect(d!.placeholder).toBe(true);
  });
  it("import IGST, confirmed recoverable: 1410, no flag", () => {
    const bs = [book("co-sg", "SGD"), book("co-in", "INR", "true")];
    const [d] = drafts(run(lc([c("import-igst", 1600, "co-in")]), bs));
    expect(sum(d!, "debit", "1410")).toBe(1600);
    expect(d!.placeholder).toBeUndefined();
    valid([d!], bs);
  });
  it("import IGST, confirmed not recoverable: payer inventory, no flag, still 2160", () => {
    const bs = [book("co-sg", "SGD"), book("co-in", "INR", "false")];
    const [d] = drafts(run(lc([c("import-igst", 1600, "co-in"), c("duty", 400, "co-in")]), bs));
    expect(has(d!, "1410")).toBe(false);
    expect(sum(d!, "debit", "1300")).toBe(2000);
    expect(sum(d!, "credit", "2160")).toBe(2000);
    expect(d!.placeholder).toBeUndefined();
    valid([d!], bs);
  });
  it("the flag stays off a payer book with no IGST, even when another book is flagged", () => {
    const ds = drafts(run(lc([c("freight", 100, "co-sg", "SGD"), c("import-igst", 1600, "co-in")])));
    expect(ds[0]!.placeholder).toBeUndefined();
    expect(ds[1]!.placeholder).toBe(true);
  });
  it("refuses an unposted landed cost and a payer with no book; no charges gives no draft", () => {
    expect(refusal(run(lc([c("freight", 1, "co-sg", "SGD")], { status: "draft" })))).toMatch(/not posted/);
    expect(refusal(run(lc([c("freight", 1, "co-xx", "SGD")])))).toMatch(/co-xx/);
    expect(drafts(run(lc([])))).toEqual([]);
  });
  it("refuses a charge dated before any rate with pair and date", () => {
    expect(refusal(run(lc([c("duty", 1000, "co-in", "USD")]), books, "2026-10-01"))).toBe("Add the USD→INR rate for 2026-10-01");
  });
});

describe("purity and local dates", () => {
  const deepFreeze = <T>(o: T): T => {
    if (o && typeof o === "object" && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.values(o as Record<string, unknown>).forEach(deepFreeze);
    }
    return o;
  };

  it("does not mutate frozen inputs and copies the local date string as given", () => {
    const e = deepFreeze({ rates: [...rates, { from: "USD", to: "SGD", date: "2026-11-30", rate: 1.35 }], books: [...books] });
    const p = deepFreeze(po());
    const rc = deepFreeze(receipt({ receivedOn: "2026-11-30" }));
    const inv = deepFreeze(invoice({ invoiceDate: "2026-11-30" }));
    const n = deepFreeze(note());
    const l = deepFreeze(lc([c("freight", 500, "co-sg", "USD")]));
    const before = JSON.stringify([e, p, rc, inv, n, l]);
    const all = [
      ...drafts(postReceipt({ ...e, receipt: rc, po: p, garmentIds: garments })),
      ...drafts(postSupplierInvoice({ ...e, invoice: inv, po: p, match: matchInvoice(p, inv), receipts: [rc] })),
      ...drafts(postDebitNote({ ...e, note: n, po: p, date: "2026-11-30", garmentIds: garments })),
      ...drafts(postPayment({ ...e, runId: "run1", supplierId: "s1", payDate: "2026-11-30", currency: "USD", amount: 10, bookedMinor: 1300 })),
      ...drafts(postLandedCost({ ...e, lc: l, date: "2026-11-30" })),
    ];
    expect(JSON.stringify([e, p, rc, inv, n, l])).toBe(before);
    expect(all).toHaveLength(5);
    all.forEach((d) => expect(d.date).toBe("2026-11-30"));
    valid(all);
  });
});

import { describe, expect, it } from "vitest";

import { INVOICE_STATUSES } from "../procurement/supplier-invoice";
import {
  apAgeing,
  bucketOf,
  creditsInRuns,
  invoicesInLiveRuns,
  openCredits,
  paymentsDue,
  type PayableInvoice,
  type PayableNote,
  type RunRef,
} from "./payables";

const TODAY = "2026-12-14";
const inv = (id: string, dueDate: string, over: Partial<PayableInvoice> = {}): PayableInvoice => ({
  id, number: `INV-${id}`, supplierId: "s1", poId: "po1", dueDate, status: "approved", currency: "SGD", totalMinor: 10000, ...over,
});
const note = (id: string, over: Partial<PayableNote> = {}): PayableNote => ({
  id, number: `DN-${id}`, supplierId: "s1", type: "debit-note", status: "acknowledged", raisedOn: "2026-12-01", currency: "SGD", totalMinor: 2500, ...over,
});
const run = (status: RunRef["status"], invoiceIds: string[], creditNoteIds: string[] = []): RunRef => ({ status, items: [{ invoiceIds, creditNoteIds }] });
/** The ISO day `n` days before TODAY. */
const daysAgo = (n: number) => new Date(Date.UTC(2026, 11, 14) - n * 86_400_000).toISOString().slice(0, 10);

describe("paymentsDue edges", () => {
  it("returns nothing for no invoices", () => expect(paymentsDue([], [], TODAY)).toEqual([]));

  it("an invoice due today is not overdue: it sorts after every overdue one", () => {
    const out = paymentsDue([inv("today", TODAY), inv("late", daysAgo(1)), inv("later", "2026-12-15")], [], TODAY);
    expect(out.map((i) => i.id)).toEqual(["late", "today", "later"]);
  });

  it("orders overdue oldest first, then by due date, then by number on a tie", () => {
    const out = paymentsDue([inv("b", "2026-12-01"), inv("a", "2026-12-01"), inv("c", "2026-11-01"), inv("z", "2026-12-20"), inv("y", "2026-12-20")], [], TODAY);
    expect(out.map((i) => i.id)).toEqual(["c", "a", "b", "y", "z"]);
  });

  it.each(INVOICE_STATUSES.filter((s) => s !== "approved"))("leaves out a %s invoice", (status) => {
    expect(paymentsDue([inv("a", TODAY, { status })], [], TODAY)).toEqual([]);
  });

  it.each(["draft", "approved", "file-generated"] as const)("a %s run holds its invoices", (status) => {
    expect(paymentsDue([inv("a", TODAY), inv("b", TODAY)], [run(status, ["a"])], TODAY).map((i) => i.id)).toEqual(["b"]);
  });

  it("an invoice freed by a cancelled run is due again, even if another cancelled run also named it", () => {
    expect(paymentsDue([inv("a", TODAY)], [run("cancelled", ["a"]), run("cancelled", ["a"])], TODAY)).toHaveLength(1);
  });

  it("an invoice held by any one live run among cancelled ones stays out", () => {
    expect(paymentsDue([inv("a", TODAY)], [run("cancelled", ["a"]), run("draft", ["a"])], TODAY)).toEqual([]);
  });

  it("does not reorder or change the caller's array", () => {
    const list = Object.freeze([inv("late2", "2026-12-20"), inv("late1", "2026-11-01")]);
    const out = paymentsDue(list, [], TODAY);
    expect(list.map((i) => i.id)).toEqual(["late2", "late1"]);
    expect(out).not.toBe(list);
  });
});

describe("live and used sets", () => {
  it("a paid run keeps its invoices (no longer due) and its credits used", () => {
    const runs = [run("paid", ["a"], ["n1"])];
    expect(paymentsDue([inv("a", TODAY)], runs, TODAY)).toEqual([]);
    expect(openCredits([note("n1")], runs)).toEqual([]);
  });
  it("a cancelled run frees both", () => {
    const runs = [run("cancelled", ["a"], ["n1"])];
    expect(invoicesInLiveRuns(runs).size).toBe(0);
    expect(creditsInRuns(runs).size).toBe(0);
  });
  it("reads every item of a run, not only the first", () => {
    const r: RunRef = { status: "approved", items: [{ invoiceIds: ["a"], creditNoteIds: [] }, { invoiceIds: ["b"], creditNoteIds: ["n2"] }] };
    expect([...invoicesInLiveRuns([r])].sort()).toEqual(["a", "b"]);
    expect([...creditsInRuns([r])]).toEqual(["n2"]);
  });
});

describe("openCredits edges", () => {
  it("returns nothing for no notes", () => expect(openCredits([], [run("draft", [], ["x"])])).toEqual([]));
  it("leaves out settled and raised debit notes and every non-debit-note type", () => {
    const notes = [note("1", { status: "settled" }), note("2", { status: "raised" }), note("3", { type: "credit-note-request" }), note("4", { type: "goods-return" }), note("5")];
    expect(openCredits(notes, []).map((n) => n.id)).toEqual(["5"]);
  });
  it.each(["draft", "approved", "file-generated", "paid"] as const)("a %s run has used its credit", (status) => {
    expect(openCredits([note("1")], [run(status, [], ["1"])])).toEqual([]);
  });
  it("keeps the caller's order", () => {
    expect(openCredits([note("b"), note("a")], []).map((n) => n.id)).toEqual(["b", "a"]);
  });
});

describe("bucketOf boundaries", () => {
  it.each([
    [-1, "notDue"], [0, "notDue"], [1, "d1to30"], [30, "d1to30"], [31, "d31to60"], [60, "d31to60"],
    [61, "d61to90"], [90, "d61to90"], [91, "d90plus"], [400, "d90plus"],
  ] as const)("%i days past due is %s", (days, bucket) => {
    expect(bucketOf(daysAgo(days), TODAY)).toBe(bucket);
  });
  it("counts across a month end and a leap day correctly (calendar days, not 30-day months)", () => {
    expect(bucketOf("2028-01-30", "2028-02-29")).toBe("d1to30"); // 30 days
    expect(bucketOf("2028-01-29", "2028-02-29")).toBe("d31to60"); // 31 days
  });
  it("refuses a day that is not YYYY-MM-DD", () => {
    expect(() => bucketOf("2026-02-30", TODAY)).toThrow();
    expect(() => bucketOf("14/12/2026", TODAY)).toThrow();
  });
});

describe("apAgeing edges", () => {
  it("returns no currencies for nothing owed", () => {
    expect(apAgeing([], [], TODAY)).toEqual([]);
    expect(apAgeing([inv("a", TODAY, { status: "paid" })], [note("1", { status: "settled" })], TODAY)).toEqual([]);
  });

  it("puts each boundary day in its bucket and totals the row", () => {
    const days = [0, 1, 30, 31, 60, 61, 90, 91];
    const out = apAgeing(days.map((d, i) => inv(`i${d}`, daysAgo(d), { totalMinor: 10 ** i })), [], TODAY);
    expect(out).toHaveLength(1);
    expect(out[0]!.suppliers[0]).toEqual({
      supplierId: "s1", notDue: 1, d1to30: 10 + 100, d31to60: 1000 + 10000, d61to90: 100000 + 1000000, d90plus: 10000000, total: 11111111,
    });
  });

  it("counts approved and on-hold invoices only", () => {
    const list = INVOICE_STATUSES.map((status, i) => inv(`i${i}`, TODAY, { status, totalMinor: 100 }));
    expect(apAgeing(list, [], TODAY)[0]!.totals.total).toBe(200);
  });

  it("ages credits from raisedOn as negative amounts, ignoring any invoice due date", () => {
    const out = apAgeing([inv("a", TODAY, { totalMinor: 10000 })], [note("1", { raisedOn: daysAgo(45), totalMinor: 2500 })], TODAY);
    expect(out[0]!.suppliers[0]).toMatchObject({ notDue: 10000, d31to60: -2500, total: 7500 });
  });

  it("only acknowledged debit notes count as credits", () => {
    const notes = [note("1", { status: "raised" }), note("2", { status: "settled" }), note("3", { type: "goods-return" }), note("4", { totalMinor: 1 })];
    expect(apAgeing([], notes, TODAY)[0]!.totals.total).toBe(-1);
  });

  it("a supplier with only credits nets negative", () => {
    const out = apAgeing([inv("a", TODAY, { totalMinor: 100 })], [note("1", { totalMinor: 300, raisedOn: TODAY })], TODAY);
    expect(out[0]!.suppliers[0]).toMatchObject({ notDue: -200, total: -200 });
  });

  it("keeps currencies apart (sorted), never adding SGD to USD, with per-currency totals", () => {
    const out = apAgeing(
      [inv("a", TODAY, { currency: "USD", supplierId: "s2", totalMinor: 700 }), inv("b", TODAY, { currency: "SGD", totalMinor: 100 }), inv("c", daysAgo(5), { currency: "USD", supplierId: "s1", totalMinor: 50 })],
      [note("1", { currency: "INR", supplierId: "s1", totalMinor: 9 })],
      TODAY,
    );
    expect(out.map((c) => c.currency)).toEqual(["INR", "SGD", "USD"]);
    expect(out[0]!.totals).toMatchObject({ total: -9 });
    expect(out[1]!.totals).toMatchObject({ notDue: 100, total: 100 });
    expect(out[2]!.suppliers.map((s) => s.supplierId)).toEqual(["s1", "s2"]);
    expect(out[2]!.totals).toEqual({ notDue: 700, d1to30: 50, d31to60: 0, d61to90: 0, d90plus: 0, total: 750 });
  });

  it("totals equal the sum of supplier rows and each row's total equals its buckets", () => {
    const out = apAgeing(
      [inv("a", daysAgo(10), { supplierId: "s3" }), inv("b", daysAgo(100), { supplierId: "s1" }), inv("c", daysAgo(70), { supplierId: "s2" })],
      [note("1", { supplierId: "s2", raisedOn: daysAgo(31) })],
      TODAY,
    )[0]!;
    expect(out.suppliers.map((s) => s.supplierId)).toEqual(["s1", "s2", "s3"]);
    for (const s of out.suppliers) expect(s.notDue + s.d1to30 + s.d31to60 + s.d61to90 + s.d90plus).toBe(s.total);
    expect(out.totals.total).toBe(out.suppliers.reduce((t, s) => t + s.total, 0));
  });

  it("does not change the caller's invoices or notes", () => {
    const invoices = Object.freeze([Object.freeze(inv("a", TODAY))]);
    const notes = Object.freeze([Object.freeze(note("1"))]);
    expect(() => apAgeing(invoices, notes, TODAY)).not.toThrow();
  });
});

import { describe, expect, it } from "vitest";

import { apAgeing, openCredits, paymentsDue, type PayableInvoice, type PayableNote, type RunRef } from "./payables";

const inv = (id: string, dueDate: string, over: Partial<PayableInvoice> = {}): PayableInvoice => ({
  id, number: `INV-${id}`, supplierId: "s1", poId: "po1", dueDate, status: "approved", currency: "SGD", totalMinor: 10000, ...over,
});
const note = (id: string, over: Partial<PayableNote> = {}): PayableNote => ({
  id, number: `DN-${id}`, supplierId: "s1", type: "debit-note", status: "acknowledged", raisedOn: "2026-12-01", currency: "SGD", totalMinor: 2500, ...over,
});
const run = (status: RunRef["status"], invoiceIds: string[], creditNoteIds: string[] = []): RunRef => ({ status, items: [{ invoiceIds, creditNoteIds }] });

describe("paymentsDue", () => {
  it("lists approved invoices outside live runs, overdue first then by due date", () => {
    const list = [inv("a", "2026-12-20"), inv("b", "2026-12-01"), inv("c", "2026-11-01"), inv("d", "2026-12-15", { status: "on-hold" }), inv("e", "2026-11-15"), inv("f", "2026-12-16")];
    const out = paymentsDue(list, [run("draft", ["e"]), run("cancelled", ["f"])], "2026-12-14");
    expect(out.map((i) => i.id)).toEqual(["c", "b", "f", "a"]);
  });
  it("never shows an invoice of a paid run as due again", () => {
    expect(paymentsDue([inv("a", "2026-12-20")], [run("paid", ["a"])], "2026-12-14")).toEqual([]);
  });
  it("frees invoices of a cancelled run and holds those of a file-generated one", () => {
    expect(paymentsDue([inv("a", "2026-12-20")], [run("file-generated", ["a"])], "2026-12-14")).toEqual([]);
    expect(paymentsDue([inv("a", "2026-12-20")], [run("cancelled", ["a"])], "2026-12-14")).toHaveLength(1);
  });
});

describe("openCredits", () => {
  it("keeps acknowledged debit notes not applied in a live or paid run", () => {
    const notes = [note("1"), note("2"), note("3"), note("4", { status: "raised" }), note("5", { type: "goods-return" }), note("6")];
    const out = openCredits(notes, [run("draft", [], ["2"]), run("paid", [], ["3"]), run("cancelled", [], ["6"])]);
    expect(out.map((n) => n.id)).toEqual(["1", "6"]);
  });
});

describe("apAgeing", () => {
  it("buckets by days past due, credits negative, per currency", () => {
    const asOf = "2026-12-14";
    const out = apAgeing(
      [inv("a", "2026-12-14"), inv("b", "2026-12-13"), inv("c", "2026-11-14"), inv("d", "2026-10-15"), inv("e", "2026-09-15"), inv("f", "2026-09-14"), inv("g", "2026-12-01", { currency: "USD", supplierId: "s2" }), inv("h", "2026-12-01", { status: "paid" })],
      [note("1")],
      asOf,
    );
    expect(out.map((c) => c.currency)).toEqual(["SGD", "USD"]);
    const sgd = out[0]!;
    expect(sgd.suppliers).toHaveLength(1);
    expect(sgd.suppliers[0]).toMatchObject({ notDue: 10000, d1to30: 10000 + 10000 - 2500, d31to60: 10000, d61to90: 10000, d90plus: 10000, total: 60000 - 2500 });
    expect(out[1]!.totals).toMatchObject({ d1to30: 10000, total: 10000 });
  });
  it("counts on-hold invoices as owed", () => {
    expect(apAgeing([inv("a", "2026-12-20", { status: "on-hold" })], [], "2026-12-14")[0]!.totals.notDue).toBe(10000);
  });
});

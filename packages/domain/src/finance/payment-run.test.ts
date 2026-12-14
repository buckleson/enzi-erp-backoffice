import { describe, expect, it } from "vitest";

import { approveRun, cancelRun, generateBankList, itemReference, makeRun, markPaid, nextRunNumber, payeeProblem, type Payee, type PaymentRun, type RunData, type RunInput } from "./payment-run";
import type { PayableInvoice, PayableNote } from "./payables";

const user = (id: string, role: "finance" | "founder" | "sourcing") => ({ user: { id, name: id, role }, at: "2026-12-14T10:00:00Z" });
const maker = user("u1", "finance");
const boss = user("u2", "founder");
const inv = (id: string, over: Partial<PayableInvoice> = {}): PayableInvoice => ({ id, number: `INV-${id}`, supplierId: "s1", poId: "po", dueDate: "2026-12-10", status: "approved", currency: "SGD", totalMinor: 10000, ...over });
const note = (id: string, over: Partial<PayableNote> = {}): PayableNote => ({ id, number: `DN-${id}`, supplierId: "s1", type: "debit-note", status: "acknowledged", raisedOn: "2026-12-01", currency: "SGD", totalMinor: 2500, ...over });
const sup = (id: string, over: Partial<Payee> = {}): Payee => ({ id, name: `Sup ${id}`, status: "active", bank: { accountName: "Acme, Ltd", accountNo: "123", swift: "DBSSSGSG", verifiedBy: "u9" }, ...over });
const data = (over: Partial<RunData> = {}): RunData => ({ invoices: [inv("a"), inv("b")], notes: [note("n1")], suppliers: [sup("s1")], runs: [], ...over });
const input = (over: Partial<RunInput> = {}): RunInput => ({ companyId: "co-sg", currency: "SGD", payDate: "2026-12-15", items: [{ supplierId: "s1", invoiceIds: ["a", "b"], creditNoteIds: ["n1"] }], ...over });
const made = (): PaymentRun => {
  const r = makeRun(input(), data(), maker);
  if (!r.ok) throw new Error(r.error);
  return r.patch;
};
const err = (r: { ok: boolean; error?: string }) => (r.ok ? "ok" : r.error);

describe("makeRun", () => {
  it("nets credits per supplier in minor units and numbers the run", () => {
    const run = made();
    expect(run).toMatchObject({ number: "PMT-SG-0001", status: "draft", companyId: "co-sg" });
    expect(run.items).toEqual([{ supplierId: "s1", invoiceIds: ["a", "b"], creditNoteIds: ["n1"], amountMinor: 17500, reference: "PMT-SG-0001-1" }]);
  });
  it("takes the next number", () => {
    expect(nextRunNumber(["PMT-SG-0007", "x"])).toBe("PMT-SG-0008");
    expect(itemReference("PMT-SG-0001", 2)).toBe("PMT-SG-0001-2");
  });
  it("refuses an impossible pay date", () => expect(err(makeRun(input({ payDate: "2026-02-30" }), data(), maker))).toMatch(/real date/));
  it("refuses without payment.prepare", () => expect(err(makeRun(input(), data(), user("u3", "sourcing")))).toMatch(/Only finance/));
  it("refuses another company", () => expect(err(makeRun(input({ companyId: "co-in" }), data(), maker))).toMatch(/Singapore pays/));
  it("refuses an on-hold, unapproved, taken or foreign-currency invoice", () => {
    expect(err(makeRun(input(), data({ invoices: [inv("a", { status: "on-hold" }), inv("b")] }), maker))).toMatch(/on hold/);
    expect(err(makeRun(input(), data({ invoices: [inv("a", { status: "matched" }), inv("b")] }), maker))).toMatch(/not approved/);
    expect(err(makeRun(input(), data({ invoices: [inv("a", { currency: "USD" }), inv("b")] }), maker))).toMatch(/nothing is converted/);
    const live = { ...made(), status: "approved" as const };
    expect(err(makeRun(input(), data({ runs: [live] }), maker))).toMatch(/already in a payment run/);
    expect(makeRun(input(), data({ runs: [{ ...live, status: "cancelled" }] }), maker).ok).toBe(true);
  });
  it("refuses an inactive supplier and a bad bank", () => {
    expect(err(makeRun(input(), data({ suppliers: [sup("s1", { status: "on-hold" })] }), maker))).toMatch(/not active/);
    expect(err(makeRun(input(), data({ suppliers: [sup("s1", { bank: undefined })] }), maker))).toMatch(/no bank account/);
    expect(err(makeRun(input(), data({ suppliers: [sup("s1", { bank: { accountName: "A", accountNo: "1", swift: "X" } })] }), maker))).toMatch(/not verified/);
    expect(payeeProblem({ accountName: "A", accountNo: "1", verifiedBy: "u" })).toMatch(/incomplete/);
  });
  it("refuses a net at or below zero and a used credit", () => {
    expect(err(makeRun(input(), data({ notes: [note("n1", { totalMinor: 20000 })] }), maker))).toMatch(/nothing to pay/);
    const taken = { ...made(), status: "paid" as const };
    expect(err(makeRun(input({ items: [{ supplierId: "s1", invoiceIds: ["a"], creditNoteIds: ["n1"] }] }), data({ runs: [{ ...taken, items: [{ ...taken.items[0]!, invoiceIds: ["z"] }] }] }), maker))).toMatch(/already applied/);
  });
});

describe("approve, bank list, paid, cancel", () => {
  it("flows draft to paid, the bank list only once", () => {
    const d = made();
    expect(err(approveRun(d, maker))).toMatch(/other than|Someone other/);
    expect(err(approveRun(d, user("u3", "sourcing")))).toMatch(/Only finance/);
    const a = approveRun(d, boss);
    if (!a.ok) throw new Error(a.error);
    const approved = { ...d, ...a.patch };
    expect(err(markPaid(approved, "2026-12-16", boss))).toMatch(/bank list/);
    const g = generateBankList(approved, [sup("s1")], boss);
    if (!g.ok) throw new Error(g.error);
    expect(g.patch.csv).toBe('Payee,Account name,Account no,IFSC/SWIFT,Amount,Currency,Reference\r\nSup s1,"Acme, Ltd",123,DBSSSGSG,175.00,SGD,PMT-SG-0001-1\r\n');
    const filed = { ...approved, ...g.patch };
    expect(err(generateBankList(filed, [sup("s1")], boss))).toMatch(/already made/);
    expect(err(cancelRun(filed, boss))).toMatch(/only a draft or approved/);
    expect(err(markPaid(filed, "2026-02-30", boss))).toMatch(/real date/);
    const p = markPaid(filed, "2026-12-16", boss);
    expect(p.ok && p.patch.status).toBe("paid");
  });
  it("refuses a bank list for a draft, and cancels a draft or approved run", () => {
    const d = made();
    expect(err(generateBankList(d, [sup("s1")], boss))).toMatch(/approve it/);
    const c = cancelRun(d, maker);
    expect(c.ok && c.patch.status).toBe("cancelled");
    expect(err(cancelRun({ ...d, status: "cancelled" }, maker))).toMatch(/only a draft/);
  });
});

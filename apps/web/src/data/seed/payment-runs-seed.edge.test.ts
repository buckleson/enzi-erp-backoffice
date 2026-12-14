// S6.16 edges: the seeded payment runs (ADR-058 + addendum 1) parse, are paid, and each covers exactly one paid invoice.
import { PAYING_COMPANY } from "@enzi/domain/finance/payment-run";
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import type { SupplierInvoice } from "@enzi/domain/procurement/supplier-invoice";
import { describe, expect, it } from "vitest";

import { runRepo, toPayableInvoice } from "@/src/modules/money/payment-runs/data";

import invoices from "./buying/invoices.json";
import pos from "./buying/purchase-orders.json";
import runs from "./money/payment-runs.json";
import users from "./users.json";

const poOf = (id: string) => pos.find((p) => p.id === id) as unknown as PurchaseOrder;
const invoiceOf = (id: string) => invoices.find((i) => i.id === id) as unknown as SupplierInvoice;
const payable = (id: string) => {
  const i = invoiceOf(id);
  return toPayableInvoice(i, poOf(i.poId));
};
const paidInvoices = invoices.filter((i) => i.status === "paid");

beforeEach(() => localStorage.clear());

describe("payment-runs seed", () => {
  it("every row parses through the repository schema and loads", async () => {
    const page = await runRepo.list({ pageSize: 10_000 });
    expect(page.items).toHaveLength(runs.length);
    expect(page.items.map((r) => r.id).sort()).toEqual(runs.map((r) => r.id).sort());
  });

  it("there are 4 seeded paid invoices and 4 runs (AC 2)", () => {
    expect(paidInvoices.map((i) => i.id).sort()).toEqual(["inv-000002", "inv-000003", "inv-000009", "inv-000010"]);
    expect(runs).toHaveLength(4);
  });

  it("numbering is sequential from PMT-SG-0001 with no gaps or repeats, and id equals number", () => {
    expect(runs.map((r) => r.number)).toEqual(runs.map((_, i) => `PMT-SG-${String(i + 1).padStart(4, "0")}`));
    expect(new Set(runs.map((r) => r.id)).size).toBe(runs.length);
    for (const r of runs) expect(r.id).toBe(r.number);
  });

  it.each(runs.map((r) => [r.number, r] as const))("%s: paid, in Singapore, one item holding exactly one paid invoice and no credits", (_, r) => {
    expect(r.status).toBe("paid");
    expect(r.companyId).toBe(PAYING_COMPANY);
    expect(r.items).toHaveLength(1);
    const [item] = r.items;
    expect(item.invoiceIds).toHaveLength(1);
    expect(item.creditNoteIds).toEqual([]);
    expect(item.reference).toBe(`${r.number}-1`);
    const inv = invoiceOf(item.invoiceIds[0]);
    expect(inv?.status).toBe("paid");
    expect(item.supplierId).toBe(inv.supplierId);
  });

  it.each(runs.map((r) => [r.number, r] as const))("%s: the amount equals the adapter's invoice total, in the PO currency", (_, r) => {
    const p = payable(r.items[0].invoiceIds[0]);
    expect(r.items[0].amountMinor).toBe(p.totalMinor);
    expect(Number.isInteger(r.items[0].amountMinor)).toBe(true);
    expect(r.items[0].amountMinor).toBeGreaterThan(0);
    expect(r.currency).toBe(p.currency);
  });

  it("the runs cover every paid invoice exactly once, and nothing else", () => {
    const covered = runs.flatMap((r) => r.items.flatMap((i) => i.invoiceIds));
    expect(new Set(covered).size).toBe(covered.length);
    expect([...covered].sort()).toEqual(paidInvoices.map((i) => i.id).sort());
  });

  it.each(runs.map((r) => [r.number, r] as const))("%s: maker (usr-farah, finance) differs from approver (usr-sujith, founder)", (_, r) => {
    expect(r.madeBy.id).toBe("usr-farah");
    expect(r.approvedBy?.id).toBe("usr-sujith");
    expect(r.madeBy.id).not.toBe(r.approvedBy?.id);
    for (const who of [r.madeBy, r.approvedBy!]) {
      const u = users.find((x) => x.id === who.id);
      expect(u, who.id).toBeDefined();
    }
  });

  it.each(runs.map((r) => [r.number, r] as const))("%s: created <= approved <= generated <= paid, and paidOn is the paid day", (_, r) => {
    const steps = [r.createdAt, r.approvedAt, r.generatedAt, r.paidAt];
    for (const s of steps) expect(typeof s === "string" && !Number.isNaN(Date.parse(s)), String(s)).toBe(true);
    const ms = steps.map((s) => Date.parse(s!));
    for (let k = 1; k < ms.length; k++) expect(ms[k - 1] <= ms[k], `${steps[k - 1]} <= ${steps[k]}`).toBe(true);
    expect(r.paidOn).toBe(r.paidAt!.slice(0, 10));
    expect("cancelledAt" in r).toBe(false);
  });

  it("covers both SG and IN purchase orders (2 each)", () => {
    const companies = runs.map((r) => poOf(invoiceOf(r.items[0].invoiceIds[0]).poId).companyId).sort();
    expect(companies).toEqual(["co-in", "co-in", "co-sg", "co-sg"]);
  });
});

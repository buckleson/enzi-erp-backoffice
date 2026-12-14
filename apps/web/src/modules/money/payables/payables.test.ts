import { paymentsDue } from "@enzi/domain/finance/payables";
import { RUN_STATUSES } from "@enzi/domain/finance/payment-run";
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import { describe, expect, it } from "vitest";

import invoices from "@/src/data/seed/buying/invoices.json";
import pos from "@/src/data/seed/buying/purchase-orders.json";
import returns from "@/src/data/seed/buying/returns.json";
import runs from "@/src/data/seed/money/payment-runs.json";

import { toPayableInvoice, toPayableNote } from "../payment-runs/data";
import { grniRows } from "./grni";

const po = (id: string) => pos.find((p) => p.id === id) as unknown as PurchaseOrder;
const pay = (id: string) => {
  const i = invoices.find((x) => x.id === id)!;
  return toPayableInvoice(i as never, po(i.poId));
};

describe("invoice adapter", () => {
  it("totals lines plus the order line's tax, in the order's currency", () => {
    expect(pay("inv-000002")).toMatchObject({ currency: "INR", totalMinor: 28_822_500 });
    expect(pay("inv-000003").totalMinor).toBe(6_944_000);
    expect(pay("inv-000009")).toMatchObject({ currency: "EUR", totalMinor: 1_184_400 });
    expect(pay("inv-000010")).toMatchObject({ currency: "USD", totalMinor: 399_000 });
  });
  it("turns a debit note into a credit with tax", () => {
    const n = toPayableNote(returns[0] as never);
    expect(n.totalMinor).toBe(99_120); // 200 x 4.20 + 18%
  });
});

describe("payment-runs seed", () => {
  const paid = invoices.filter((i) => i.status === "paid");
  it("one paid run per paid invoice, numbered PMT-SG-0001.., amounts equal the invoice totals", () => {
    expect(runs.map((r) => r.number)).toEqual(["PMT-SG-0001", "PMT-SG-0002", "PMT-SG-0003", "PMT-SG-0004"]);
    for (const i of paid) {
      const r = runs.find((x) => x.items.some((it) => it.invoiceIds.includes(i.id)))!;
      expect(r.status).toBe("paid");
      expect(r.items[0].amountMinor).toBe(pay(i.id).totalMinor);
      expect(r.currency).toBe(pay(i.id).currency);
      expect(r.paidOn).toBe(i.history.at(-1)!.at.slice(0, 10));
    }
  });
  it("maker differs from approver, in Singapore, with a valid status", () => {
    for (const r of runs) {
      expect(r.companyId).toBe("co-sg");
      expect(RUN_STATUSES).toContain(r.status);
      expect(r.madeBy.id).not.toBe(r.approvedBy!.id);
      expect(r.generatedAt! < r.paidAt!).toBe(true);
    }
  });
  it("paid invoices are not due", () => {
    const due = paymentsDue(invoices.map((i) => pay(i.id)), runs as never, "2026-12-14");
    expect(due.map((i) => i.id)).toEqual(["inv-000004", "inv-000005"]);
  });
});

describe("GRNI", () => {
  it("lists received minus invoiced, skipping cancelled orders, with SGD at the newest rate", () => {
    const rows = grniRows(pos as never, [{ from: "USD", to: "SGD", date: "2026-12-08", rate: 1.35 }], "2026-12-14");
    expect(rows.every((r) => r.qty > 0)).toBe(true);
    expect(rows.some((r) => ["po-in-000221", "po-sg-000008"].includes(r.poId))).toBe(false);
  });
});

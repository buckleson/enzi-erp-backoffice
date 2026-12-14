import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/money/payment-runs.json";

import { toMinor } from "@enzi/domain/finance/money";
import type { PayableInvoice, PayableNote } from "@enzi/domain/finance/payables";
import { RUN_STATUSES } from "@enzi/domain/finance/payment-run";
import { round2, type PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import { returnTotals, type ReturnNote } from "@enzi/domain/procurement/return-note";
import type { SupplierInvoice } from "@enzi/domain/procurement/supplier-invoice";
import { z } from "zod";

const Who = z.object({ id: z.string().min(1), name: z.string().min(1) });
const PaymentRunSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  number: z.string().regex(/^PMT-SG-\d+$/),
  companyId: z.string().min(1),
  currency: z.string().regex(/^[A-Z]{3}$/),
  payDate: z.string(),
  status: z.enum(RUN_STATUSES),
  items: z.array(
    z.object({
      supplierId: z.string().min(1),
      invoiceIds: z.array(z.string()),
      creditNoteIds: z.array(z.string()),
      amountMinor: z.number().int(),
      reference: z.string().min(1),
    }),
  ),
  madeBy: Who,
  approvedBy: Who.optional(),
  approvedAt: z.string().optional(),
  generatedAt: z.string().optional(),
  generatedBy: z.string().optional(),
  paidAt: z.string().optional(),
  paidOn: z.string().optional(),
  cancelledAt: z.string().optional(),
  history: z.array(z.object({ at: z.string(), by: z.string(), text: z.string() })),
});
type RunRecord = z.infer<typeof PaymentRunSchema>;

export const runRepo = createLocalRepository<RunRecord>({
  name: "money-payment-runs",
  schema: PaymentRunSchema,
  seed: seed as never,
  version: 1,
});
export const runHooks = createEntityHooks("money-payment-runs", runRepo);

/** What the supplier billed: lines at the billed rate, plus each line's tax at the order line's tax %, in minor units of the order's currency. */
export function toPayableInvoice(inv: SupplierInvoice, po: Pick<PurchaseOrder, "currency" | "lines">): PayableInvoice {
  let net = 0;
  let tax = 0;
  for (const l of inv.lines) {
    const amount = l.qty * l.rate;
    net += amount;
    tax += (amount * (po.lines.find((p) => p.id === l.poLineId)?.taxPct ?? 0)) / 100;
  }
  return {
    id: inv.id,
    number: inv.number,
    supplierId: inv.supplierId,
    poId: inv.poId,
    dueDate: inv.dueDate,
    status: inv.status,
    currency: po.currency,
    totalMinor: toMinor(round2(net) + round2(tax), po.currency),
  };
}

/** A return note as a credit: its total with tax, in the note's own currency. */
export function toPayableNote(n: ReturnNote): PayableNote {
  return {
    id: n.id,
    number: n.number,
    supplierId: n.supplierId,
    type: n.type,
    status: n.status,
    raisedOn: n.raisedOn,
    currency: n.currency,
    totalMinor: toMinor(returnTotals(n).total, n.currency),
  };
}

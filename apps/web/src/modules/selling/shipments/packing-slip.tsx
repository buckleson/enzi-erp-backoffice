"use client";

import { Button, EmptyState, formatDate, Skeleton } from "@enzi/ui";
import Link from "next/link";
import { recordHref } from "@/src/shell/links";
import { ALL as ALL_STYLES, skuLabel, stylesHooks } from "@/src/modules/stock/styles/data";
import { customerHooks } from "../customers/data";
import { orderHooks } from "../orders/data";
import { shipmentHooks } from "./data";

/** Statuses before the box is closed: no slip yet. */
const NOT_PACKED = ["pick", "picked"];

const back = (
  <Button asChild variant="outline">
    <Link href="/selling/shipments">Back to shipments</Link>
  </Button>
);

export function PackingSlip({ id }: { id: string }) {
  const { data: shipment, isLoading } = shipmentHooks.useOne(id);
  const { data: order, isLoading: orderLoading } = orderHooks.useOne(shipment?.orderId);
  const { data: customer, isLoading: customerLoading } = customerHooks.useOne(order?.customerId);
  const { data: styles } = stylesHooks.useList(ALL_STYLES);

  if (isLoading || !styles || orderLoading || customerLoading) return <Skeleton className="h-40 w-full" />;
  if (!shipment) return <EmptyState title="We can't find that shipment." description="It may have been deleted, or the link is out of date." action={back} />;
  if (NOT_PACKED.includes(shipment.status)) {
    return <EmptyState title="This shipment is not packed yet." description="The packing slip is ready once the shipment has been packed." action={back} />;
  }

  const packed = [...shipment.history].reverse().find((h) => h.text === "Packed");
  const total = shipment.lines.reduce((n, l) => n + l.qty, 0);
  const to = order?.shipTo;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
        <Button variant="outline" asChild>
          <Link href={recordHref("shipments", shipment.id)}>Back to the shipment</Link>
        </Button>
      </div>

      <article className="mx-auto w-full max-w-[210mm] bg-card p-8 text-foreground shadow-sm print:max-w-none print:p-0 print:text-black print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b border-border pb-4">
          <h1 className="font-display text-2xl font-semibold">Packing slip</h1>
          <div className="text-right text-sm">
            <p className="font-mono">{shipment.number}</p>
            <p>Order <span className="font-mono">{order?.number ?? "—"}</span></p>
            {packed ? <p>Packed {formatDate(packed.at)}</p> : null}
          </div>
        </header>

        <section className="flex flex-col gap-0.5 py-4 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground print:text-black">Ship to</h2>
          <p className="font-medium">{customer?.name ?? to?.name ?? "Customer not listed"}</p>
          {to ? (
            <>
              {customer?.name && to.name !== customer.name ? <p>{to.name}</p> : null}
              <p>{to.line}</p>
              <p>
                {to.city} {to.pin}, {to.stateCode}
              </p>
            </>
          ) : null}
        </section>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-y border-border text-left">
              <th className="px-2 py-1.5">Item</th>
              <th className="px-2 py-1.5 text-right">Pieces</th>
            </tr>
          </thead>
          <tbody>
            {shipment.lines.map((l, i) => (
              <tr key={`${l.skuId}-${i}`} className="border-b border-border break-inside-avoid">
                <td className="px-2 py-1.5">{skuLabel(l.skuId, styles.items)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{l.qty}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="px-2 py-1.5 font-semibold">Total pieces</td>
              <td className="px-2 py-1.5 text-right font-mono font-semibold">{total}</td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  );
}

"use client";

import { Button, EmptyState, formatDate, formatQty, Skeleton } from "@enzi/ui";
import Link from "next/link";
import { recordHref } from "@/src/shell/links";
import { useMasters } from "../masters";
import { quoteHooks } from "./data";

/** A request for quotation: what we want and by when, with no prices. */
export function RfqPrint({ id }: { id: string }) {
  const m = useMasters();
  const { data: rfq, isLoading } = quoteHooks.useOne(id);

  if (isLoading || m.loading) return <Skeleton className="h-40 w-full" />;
  if (!rfq) {
    return (
      <EmptyState
        title="We can't find that quote request."
        description="It may have been removed, or the link is out of date."
        action={
          <Button asChild variant="outline">
            <Link href="/buying/quotes">Back to quotes</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
        <Button variant="outline" asChild>
          <Link href={recordHref("quotes", rfq.id)}>Back to the request</Link>
        </Button>
      </div>
      <article className="mx-auto w-full max-w-[210mm] bg-card p-8 text-foreground shadow-sm print:max-w-none print:p-0 print:text-black print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b border-border pb-4">
          <div className="text-sm">
            <h1 className="font-display text-2xl font-semibold">Request for quotation</h1>
            <p>{rfq.title}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-mono">{rfq.number}</p>
            <p>Please answer by {formatDate(rfq.dueDate)}</p>
          </div>
        </header>
        <table className="mt-4 w-full border-collapse text-sm">
          <thead>
            <tr className="border-y border-border text-left">
              <th className="px-2 py-1.5">#</th>
              <th className="px-2 py-1.5">Item</th>
              <th className="px-2 py-1.5 text-right">Quantity</th>
            </tr>
          </thead>
          <tbody>
            {rfq.lines.map((l, i) => (
              <tr key={l.id} className="border-b border-border">
                <td className="px-2 py-1.5">{i + 1}</td>
                <td className="px-2 py-1.5">{l.description}</td>
                <td className="px-2 py-1.5 text-right font-mono">{formatQty(l.qty, l.uom)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm">Please send your rate per unit, currency, lead time and how long the quote stands.</p>
      </article>
    </div>
  );
}

"use client";

import { can } from "@enzi/domain/access";
import { fromMinor } from "@enzi/domain/finance/money";
import { Button, DataTable, ErrorState, StatusPill, formatMoney } from "@enzi/ui";
import Link from "next/link";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { ALL_ROWS, poHooks } from "../../buying/purchase-orders/data";
import { receiptHooks } from "../../buying/receipts/data";
import { landedCostHooks } from "./data";
import { StockValueView } from "./stock-value";

export function LandedCostList() {
  const { user } = useSession();
  const lcs = landedCostHooks.useList({ pageSize: 10_000 });
  const receipts = receiptHooks.useList(ALL_ROWS);
  const pos = poHooks.useList(ALL_ROWS);
  const receiptOf = (id: string) => receipts.data?.items.find((r) => r.id === id);
  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Landed cost"
        subtitle="Freight, insurance, duty and other charges added to what a receipt cost, shared out by SKU."
        actions={
          can(user, "money.post") ? (
            <Button asChild>
              <Link href="/money/landed-costs/new">New landed cost</Link>
            </Button>
          ) : undefined
        }
      />
      <div className="mt-6 flex flex-col gap-10">
        {lcs.isError ? (
          <ErrorState message="The landed costs could not be loaded." onRetry={() => void lcs.refetch()} />
        ) : (
          <DataTable
            caption="Landed costs"
            data={lcs.data?.items ?? []}
            loading={lcs.isPending}
            emptyText="No landed cost yet."
            columns={[
              {
                id: "number",
                header: "Number",
                accessorFn: (l) => l.number,
                cell: ({ row: { original: l } }) => (
                  <Link href={recordHref("landed-costs", l.id)} className="font-semibold text-primary-text underline">
                    {l.number}
                  </Link>
                ),
              },
              { id: "receipt", header: "Receipt", accessorFn: (l) => receiptOf(l.receiptId)?.number ?? l.receiptId },
              {
                id: "po",
                header: "Order",
                accessorFn: (l) => pos.data?.items.find((p) => p.id === receiptOf(l.receiptId)?.poId)?.number ?? "—",
              },
              {
                id: "charges",
                header: "Charges",
                accessorFn: (l) => l.charges.map((c) => formatMoney(fromMinor(c.amount, c.currency), c.currency)).join(" + "),
              },
              {
                id: "status",
                header: "Status",
                accessorFn: (l) => l.status,
                cell: ({ row: { original: l } }) =>
                  l.status === "posted" ? <StatusPill tone="green">Posted</StatusPill> : <StatusPill tone="blue">Draft</StatusPill>,
              },
            ]}
          />
        )}
        <StockValueView />
      </div>
    </>
  );
}

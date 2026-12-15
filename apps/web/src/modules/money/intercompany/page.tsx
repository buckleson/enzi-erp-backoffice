"use client";

import { formatMinor } from "@enzi/domain/finance/money";
import { Badge, DataTable, ErrorState, Skeleton, formatDate } from "@enzi/ui";
import Link from "next/link";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { ConfirmDialog, IgstDialog } from "./confirm-dialog";
import { useIntercompany, type Balance, type Transfer } from "./data";

const journalLink = (n?: string) =>
  n ? (
    <Link href={recordHref("journals", n)} className="font-mono underline">
      {n}
    </Link>
  ) : (
    <span className="text-muted-foreground">Not posted yet</span>
  );

/** Money › Intercompany: customs transfers from Singapore to India, and what each side shows as owed. */
export function Intercompany() {
  const { can } = useSession();
  const { company } = useMasters();
  const q = useIntercompany();
  if (q.isError) return <ErrorState message="The intercompany figures could not be loaded." onRetry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-40 w-full" />;
  const { transfers, balances, difference, placeholder, markup, igstPlaceholder, igst } = q.data;
  const name = (id: string) => company(id)?.name ?? id;

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Intercompany"
        subtitle="Goods change owner from Singapore to India at customs. Singapore pays the suppliers, so India owes it."
        actions={
          can("adviser.confirm") && (
            <>
              {placeholder && <ConfirmDialog markup={markup} />}
              {igstPlaceholder && <IgstDialog current={igst} />}
            </>
          )
        }
      />
      <div className="mt-6 flex flex-col gap-6">
        <section aria-label="Customs transfers" className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">Customs transfers</h2>
          {placeholder && <Badge>Placeholder – adviser to confirm</Badge>}
          <DataTable<Transfer>
            caption="Customs transfers"
            data={transfers}
            emptyText="No customs transfers yet."
            columns={[
              { id: "date", header: "Date", accessorFn: (t) => t.date, cell: ({ row: { original: t } }) => formatDate(t.date) },
              { id: "sku", header: "Item", accessorFn: (t) => t.name },
              { id: "qty", header: "Qty", accessorFn: (t) => t.qty },
              { id: "cost", header: "SG cost (SGD)", accessorFn: (t) => (t.cost === undefined ? "" : formatMinor(t.cost, "SGD")) },
              { id: "price", header: "Transfer price (SGD)", accessorFn: (t) => (t.price === undefined ? "" : formatMinor(t.price, "SGD")) },
              { id: "sg", header: "SG journal", enableSorting: false, cell: ({ row: { original: t } }) => journalLink(t.sgJournal) },
              { id: "in", header: "IN journal", enableSorting: false, cell: ({ row: { original: t } }) => journalLink(t.inJournal) },
            ]}
          />
        </section>
        <section aria-label="Intercompany balances" className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">Balances</h2>
          <DataTable<Balance>
            caption="Intercompany balances"
            data={balances}
            emptyText="No balances."
            columns={[
              { id: "book", header: "Book", accessorFn: (b) => name(b.companyId) },
              { id: "account", header: "Account", accessorFn: (b) => (b.account === "1250" ? "1250 IC receivable" : "2500 IC payable") },
              { id: "with", header: "Counterpart", accessorFn: (b) => name(b.counterpart) },
              { id: "amount", header: "Balance", accessorFn: (b) => `${b.currency} ${formatMinor(b.amount, b.currency)}` },
            ]}
          />
          <p className="text-sm">
            Difference (India payable less Singapore receivable, at today&apos;s rate):{" "}
            <strong>{difference === undefined ? "No SGD to INR rate" : `INR ${formatMinor(difference, "INR")}`}</strong>
          </p>
        </section>
      </div>
    </>
  );
}

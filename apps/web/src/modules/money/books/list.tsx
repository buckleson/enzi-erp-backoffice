"use client";

import { Button, DataTable, ErrorState, StatusPill } from "@enzi/ui";
import Link from "next/link";

import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { bookHooks } from "../data";

export function BookList() {
  const { company } = useMasters();
  const books = bookHooks.useList({ pageSize: 10_000 });
  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Books"
        subtitle="One book per company: its currency, chart of accounts and settings."
        actions={
          <Button asChild variant="outline">
            <Link href="/money/books/chart">Chart of accounts</Link>
          </Button>
        }
      />
      <div className="mt-6">
        {books.isError ? (
          <ErrorState message="The books could not be loaded." onRetry={() => void books.refetch()} />
        ) : (
          <DataTable
            caption="Books"
            data={books.data?.items ?? []}
            loading={books.isPending}
            emptyText="No book yet."
            columns={[
              {
                id: "name",
                header: "Book",
                accessorFn: (b) => company(b.companyId)?.name ?? b.name,
                cell: ({ row: { original: b } }) => (
                  <Link href={recordHref("books", b.id)} className="font-semibold text-primary-text underline">
                    {company(b.companyId)?.name ?? b.name}
                  </Link>
                ),
              },
              { id: "currency", header: "Currency", accessorFn: (b) => b.currency },
              {
                id: "status",
                header: "Status",
                accessorFn: (b) => b.status,
                cell: ({ row: { original: b } }) =>
                  b.status === "active" ? <StatusPill tone="green">Live</StatusPill> : <StatusPill tone="neutral">Not set up</StatusPill>,
              },
            ]}
          />
        )}
      </div>
    </>
  );
}

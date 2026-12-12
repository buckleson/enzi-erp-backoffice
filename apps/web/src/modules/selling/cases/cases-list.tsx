"use client";

import { localToday } from "@enzi/domain/dates";
import { can } from "@enzi/domain/access";
import { CASE_KIND_LABELS, isOverdue, type Case } from "@enzi/domain/sales/case";
import { Button, DataTable, FilterChips, formatDate, StatusPill } from "@enzi/ui";
import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";
import { ALL as PEOPLE, customerHooks } from "../customers/data";
import { ALL, caseHooks } from "./data";

const CHIPS = [
  { value: "all", label: "All" },
  { value: "mine", label: "Mine" },
  { value: "overdue", label: "Overdue" },
  { value: "closed", label: "Closed" },
];

export function CasesList() {
  const { user, users } = useSession();
  const { data, isPending } = caseHooks.useList(ALL);
  const { data: people } = customerHooks.useList(PEOPLE);
  const [chip, setChip] = useState("all");
  const today = localToday();

  const customer = new Map((people?.items ?? []).map((c) => [c.id, c.name ?? c.phone]));
  const owner = (id: string) => users.find((u) => u.id === id)?.name ?? id;
  const all = data?.items ?? [];
  const rows = all
    .filter((c) => (chip === "all" ? c.status === "open" : chip === "mine" ? c.status === "open" && c.ownerId === user.id : chip === "overdue" ? isOverdue(c, today) : c.status === "closed"))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number.localeCompare(b.number));

  const columns: ComponentProps<typeof DataTable<Case>>["columns"] = [
    {
      accessorKey: "number",
      header: "Case",
      cell: ({ row, getValue }) => (
        <Link href={recordHref("cases", row.original.id)} className="font-mono text-[13px] font-semibold text-primary-text underline">
          {getValue<string>()}
        </Link>
      ),
    },
    { id: "customer", header: "Customer", accessorFn: (c) => customer.get(c.customerId) ?? "" },
    { id: "kind", header: "Kind", accessorFn: (c) => CASE_KIND_LABELS[c.kind] },
    { accessorKey: "summary", header: "About" },
    { id: "owner", header: "Owner", accessorFn: (c) => owner(c.ownerId) },
    {
      id: "due",
      header: "Due",
      accessorFn: (c) => c.dueDate,
      cell: ({ row, getValue }) => (
        <span className="flex items-center gap-2">
          {formatDate(getValue<string>())}
          {isOverdue(row.original, today) && <StatusPill tone="red">Overdue</StatusPill>}
        </span>
      ),
    },
    { id: "status", header: "Status", accessorFn: (c) => (c.status === "closed" ? "Closed" : "Open") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Selling"
        title="Customer cases"
        subtitle="Problems customers have raised, who owns them and when they are due."
        actions={
          can(user, "case.manage") && (
            <Button asChild>
              <Link href="/selling/cases/new">Open a case</Link>
            </Button>
          )
        }
      />
      <FilterChips aria-label="Show" options={CHIPS} value={chip} onValueChange={setChip} />
      <DataTable data={rows} columns={columns} caption={`${rows.length} of ${all.length} cases`} searchable loading={isPending} emptyText="No case matches this filter." />
    </div>
  );
}

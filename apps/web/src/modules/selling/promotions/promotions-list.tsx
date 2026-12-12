"use client";

import { can } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { Button, DataTable, FilterChips, StatusPill, statusTone } from "@enzi/ui";
import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { useSession } from "@/src/data/session";
import { editHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";
import { ALL as ALL_STYLES, stylesHooks } from "../../stock/styles/data";
import { ALL, describePromotion, promotionHooks, promotionStatus, type PromotionRow, type PromotionStatus } from "./data";

export const KIND_LABEL = { code: "Discount code", "buy-x-get-y": "Buy X get Y", "price-drop": "Price drop", member: "Member offer" } as const;
const STATUS: Record<PromotionStatus, { label: string; state: string }> = {
  scheduled: { label: "Scheduled", state: "requested" },
  live: { label: "Live", state: "open" },
  ended: { label: "Ended", state: "closed" },
};
const CHIPS = [
  { value: "all", label: "All" },
  { value: "scheduled", label: "Scheduled" },
  { value: "live", label: "Live" },
  { value: "ended", label: "Ended" },
];

export function PromotionsList() {
  const { user } = useSession();
  const { data, isPending } = promotionHooks.useList(ALL);
  const styles = stylesHooks.useList(ALL_STYLES);
  const [chip, setChip] = useState("all");
  const today = localToday();
  const manage = can(user, "promotion.manage");
  const styleName = (code: string) => styles.data?.items.find((s) => s.code === code)?.name ?? code;

  const all = data?.items ?? [];
  const shown = all.filter((p) => chip === "all" || promotionStatus(p, today) === chip);

  const columns: ComponentProps<typeof DataTable<PromotionRow>>["columns"] = [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) =>
        manage ? (
          <Link href={editHref("promotions", row.original.id)} className="font-semibold text-primary-text underline">
            {row.original.name}
          </Link>
        ) : (
          row.original.name
        ),
    },
    { id: "kind", header: "Kind", accessorFn: (p) => KIND_LABEL[p.kind] },
    { id: "gives", header: "What it gives", accessorFn: (p) => describePromotion(p, styleName) },
    { accessorKey: "startsOn", header: "Starts" },
    { accessorKey: "endsOn", header: "Ends" },
    {
      id: "status",
      header: "Status",
      accessorFn: (p) => promotionStatus(p, today),
      cell: ({ row }) => {
        const s = STATUS[promotionStatus(row.original, today)];
        return <StatusPill tone={statusTone(s.state)}>{s.label}</StatusPill>;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Selling"
        title="Promotions"
        subtitle="Discount codes, buy X get Y, price drops and member offers. One promotion per line; the best price wins."
        actions={
          manage && (
            <Button asChild>
              <Link href="/selling/promotions/new">Add a promotion</Link>
            </Button>
          )
        }
      />
      <FilterChips aria-label="Status" options={CHIPS} value={chip} onValueChange={setChip} />
      <DataTable data={shown} columns={columns} caption={`${shown.length} of ${all.length} promotions`} loading={isPending} emptyText="No promotion matches this filter." />
    </div>
  );
}

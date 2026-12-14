"use client";

import { DataTable } from "@enzi/ui";
import Link from "next/link";

import type { PostingException } from "./posting";

/** What cannot post yet, each with the reason and a link to the source. */
export function Exceptions({ exceptions }: { exceptions: readonly PostingException[] }) {
  return (
    <DataTable
      caption="Events that cannot post"
      data={[...exceptions]}
      emptyText="Nothing is waiting: every event can post."
      columns={[
        {
          id: "source",
          header: "Event",
          accessorFn: (e) => e.label,
          cell: ({ row: { original: e } }) =>
            e.href ? (
              <Link href={e.href} className="font-semibold text-primary-text underline">
                {e.label}
              </Link>
            ) : (
              e.label
            ),
        },
        { id: "type", header: "Kind", accessorFn: (e) => e.sourceType },
        { id: "reason", header: "Why it cannot post", accessorFn: (e) => e.reason },
      ]}
    />
  );
}

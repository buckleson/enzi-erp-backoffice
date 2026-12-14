"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ManualJournalForm } from "@/src/modules/money/journals/manual-form";

function Chosen() {
  return <ManualJournalForm id={useSearchParams().get("id") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense>
      <Chosen />
    </Suspense>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { InspectionForm } from "@/src/modules/making/inspections/form";

function Chosen() {
  return <InspectionForm prd={useSearchParams().get("prd") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense>
      <Chosen />
    </Suspense>
  );
}

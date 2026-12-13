"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ProductionOrderForm } from "@/src/modules/making/production-orders/form";

function Chosen() {
  const params = useSearchParams();
  return <ProductionOrderForm po={params.get("po") ?? undefined} line={params.get("line") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense>
      <Chosen />
    </Suspense>
  );
}

import { Suspense } from "react";

import { WarehouseReportsPage } from "@/src/modules/warehouse/reports/reports-page";

export default function WarehouseReportsRoute() {
  return (
    <Suspense>
      <WarehouseReportsPage />
    </Suspense>
  );
}

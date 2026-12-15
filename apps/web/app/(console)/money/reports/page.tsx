import { Suspense } from "react";

import { MoneyReports } from "@/src/modules/money/reports/page";

export default function Page() {
  return (
    <Suspense>
      <MoneyReports />
    </Suspense>
  );
}

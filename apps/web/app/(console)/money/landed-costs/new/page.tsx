import { Suspense } from "react";

import { LandedCostNew } from "@/src/modules/money/landed-costs/form";

export default function Page() {
  return (
    <Suspense>
      <LandedCostNew />
    </Suspense>
  );
}

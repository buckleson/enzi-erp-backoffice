"use client";

import { LandedCostView } from "@/src/modules/money/landed-costs/form";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/money/landed-costs" backLabel="Landed cost" render={(id) => <LandedCostView id={id} />} />;
}

"use client";

import { ProductionOrderDetail } from "@/src/modules/making/production-orders/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making" backLabel="Production" render={(id) => <ProductionOrderDetail id={id} />} />;
}

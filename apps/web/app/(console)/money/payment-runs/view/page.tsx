"use client";

import { RunDetail } from "@/src/modules/money/payment-runs/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/money/payment-runs" backLabel="Payment runs" render={(id) => <RunDetail id={id} />} />;
}

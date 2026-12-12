"use client";

import { RecordRoute } from "@/src/shell/record-route";

import { PackingSlip } from "@/src/modules/selling/shipments/packing-slip";

export default function Page() {
  return <RecordRoute backHref="/selling/shipments" backLabel="Shipments" render={(id) => <PackingSlip id={id} />} />;
}

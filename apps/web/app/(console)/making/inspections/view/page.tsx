"use client";

import { InspectionDetail } from "@/src/modules/making/inspections/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making/inspections" backLabel="Inspections" render={(id) => <InspectionDetail id={id} />} />;
}

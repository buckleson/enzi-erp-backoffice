"use client";

import { InspectionRecordForm } from "@/src/modules/making/inspections/record";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making/inspections" backLabel="Inspections" render={(id) => <InspectionRecordForm id={id} />} />;
}

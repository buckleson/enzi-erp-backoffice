"use client";

import { RecordRoute } from "@/src/shell/record-route";
import { CaseDetail } from "@/src/modules/selling/cases/case-detail";

export default function Page() {
  return <RecordRoute backHref="/selling/cases" backLabel="Customer cases" render={(id) => <CaseDetail id={id} />} />;
}

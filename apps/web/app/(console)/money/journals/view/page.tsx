"use client";

import { JournalDetail } from "@/src/modules/money/journals/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/money/journals" backLabel="Journals" render={(id) => <JournalDetail id={id} />} />;
}

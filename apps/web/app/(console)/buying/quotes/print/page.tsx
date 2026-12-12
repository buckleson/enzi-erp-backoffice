"use client";

import { RfqPrint } from "@/src/modules/buying/quotes/rfq-print";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/buying/quotes" backLabel="Quotes" render={(id) => <RfqPrint id={id} />} />;
}

"use client";

import { RecordRoute } from "@/src/shell/record-route";

import { OpeningStock } from "@/src/modules/stock/locations/opening-stock";

export default function Page() {
  return <RecordRoute backHref="/stock/locations" backLabel="Locations" render={(id) => <OpeningStock id={id} />} />;
}

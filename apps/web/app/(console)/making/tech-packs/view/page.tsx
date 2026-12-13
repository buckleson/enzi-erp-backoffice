"use client";

import { TechPackDetail } from "@/src/modules/making/tech-packs/detail";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making/tech-packs" backLabel="Tech packs" render={(id) => <TechPackDetail id={id} />} />;
}

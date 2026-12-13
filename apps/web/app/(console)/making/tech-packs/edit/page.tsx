"use client";

import { TechPackForm } from "@/src/modules/making/tech-packs/form";
import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making/tech-packs" backLabel="Tech packs" render={(id) => <TechPackForm id={id} />} />;
}

"use client";

import { EmptyState } from "@enzi/ui";

import { RecordRoute } from "@/src/shell/record-route";

export default function Page() {
  return <RecordRoute backHref="/making" backLabel="Production" render={() => <EmptyState title="Detail comes next" description="The production order page is being built." />} />;
}

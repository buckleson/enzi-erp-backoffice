"use client";

import { RecordRoute } from "@/src/shell/record-route";

import { PromotionForm } from "@/src/modules/selling/promotions/promotion-form";

export default function Page() {
  return <RecordRoute backHref="/selling/promotions" backLabel="Promotions" render={(id) => <PromotionForm id={id} />} />;
}

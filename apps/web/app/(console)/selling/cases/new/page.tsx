"use client";

import { Suspense } from "react";
import { NewCase } from "@/src/modules/selling/cases/new-case";

export default function Page() {
  return (
    <Suspense>
      <NewCase />
    </Suspense>
  );
}

import { PageHeader } from "@/src/shell/page-header";
import { DayClose } from "@/src/modules/money/store-money/day-close";
import { Settlements } from "@/src/modules/money/store-money/settlements";

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Money" title="Store money" subtitle="Till cash in transit, bank deposits and the gateway settlement." />
      <div className="mt-6 flex flex-col gap-10">
        <DayClose />
        <Settlements />
      </div>
    </>
  );
}

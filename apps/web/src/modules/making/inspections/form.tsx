"use client";

import { localToday } from "@enzi/domain/dates";
import { INSPECTION_KINDS, aqlPlan, planInspection, type Inspection } from "@enzi/domain/production/inspection";
import {
  Button,
  Card,
  CardContent,
  Field,
  FieldError,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  toast,
} from "@enzi/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { ALL_ROWS, poHooks } from "../../buying/purchase-orders/data";
import { useActor } from "../../buying/requisitions/ctx";
import { ViewOnly } from "../../buying/requisitions/shared";
import { ALL } from "../../stock/styles/data";
import { productionOrderHooks } from "../production-orders/data";
import { serial } from "../tech-packs/data";
import { KIND_LABELS, inspectionHooks, inspectionRepo } from "./data";

export function InspectionForm({ prd }: { prd?: string }) {
  const { can } = useSession();
  const router = useRouter();
  const { ctx } = useActor();
  const m = useMasters();
  const orders = productionOrderHooks.useList(ALL);
  const pos = poHooks.useList(ALL_ROWS);
  const create = inspectionHooks.useCreate();
  const busy = useRef(false);

  const [target, setTarget] = useState(prd ? `prd|${prd}` : "");
  const [kind, setKind] = useState<Inspection["kind"] | "">("");
  const [place, setPlace] = useState("");
  const [on, setOn] = useState(localToday());
  const [lot, setLot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!can("inspection.manage")) {
    return <ViewOnly backHref="/making/inspections" backLabel="Inspections" description="Only quality control, sourcing or the founder can plan inspections." />;
  }
  if (orders.isPending || pos.isPending || m.loading) return <Skeleton className="h-40 w-full" />;

  const [type, id] = target.split("|");
  const order = type === "prd" ? orders.data?.items.find((o) => o.id === id) : undefined;
  const po = type === "po" ? pos.data?.items.find((p) => p.id === id) : pos.data?.items.find((p) => p.id === order?.poId);
  const factoryPlace = po ? m.supplier(po.supplierId)?.locationId ?? "" : "";
  const theKind: Inspection["kind"] = kind || (order ? "final" : "mill");
  const thePlace = place || factoryPlace;
  const theLot = lot ?? (order ? String(order.sizeRatio.reduce((s, r) => s + r.qty, 0)) : "");
  const plan = aqlPlan(Number(theLot));

  const choose = (v: string) => {
    setTarget(v);
    setKind("");
    setPlace("");
    setLot(null);
    setError(null);
  };

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const done = await serial(async () => {
        const existing = (await inspectionRepo.list({ pageSize: 10_000 })).items;
        const r = planInspection(
          {
            kind: theKind,
            locationId: thePlace,
            productionOrderId: order?.id,
            poId: order ? undefined : po?.id,
            plannedOn: on,
            lotSize: Number(theLot),
          },
          ctx(),
          existing,
        );
        return r.ok ? { ok: true as const, made: await create.mutateAsync(r.patch) } : r;
      });
      if (!done.ok) return void setError(done.error);
      setError(null);
      toast(`${done.made.number} is planned.`);
      router.push(recordHref("inspections", done.made.id));
    } finally {
      busy.current = false;
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Making"
        title="Plan an inspection"
        subtitle="Pick what is inspected, where and when. The sampling plan comes from the lot size."
        back={{ label: "Inspections", href: "/making/inspections" }}
      />
      <div className="mt-6 flex max-w-3xl flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-5 pt-6">
            <Field label="What is inspected" htmlFor="ins-target">
              <Select value={target} onValueChange={choose}>
                <SelectTrigger id="ins-target" aria-label="What is inspected">
                  <SelectValue placeholder="Choose a production order or purchase order" />
                </SelectTrigger>
                <SelectContent>
                  {(orders.data?.items ?? []).map((o) => (
                    <SelectItem key={o.id} value={`prd|${o.id}`}>
                      Production order {o.number}
                    </SelectItem>
                  ))}
                  {(pos.data?.items ?? [])
                    .filter((p) => !["draft", "pending-approval", "cancelled"].includes(p.status))
                    .map((p) => (
                      <SelectItem key={p.id} value={`po|${p.id}`}>
                        Purchase order {p.number} · {m.supplierName(p.supplierId)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kind" htmlFor="ins-kind">
                <Select value={theKind} onValueChange={(v) => setKind(v as Inspection["kind"])}>
                  <SelectTrigger id="ins-kind" aria-label="Kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INSPECTION_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {KIND_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Place" htmlFor="ins-place">
                <Select value={thePlace} onValueChange={setPlace}>
                  <SelectTrigger id="ins-place" aria-label="Place">
                    <SelectValue placeholder="Choose a place" />
                  </SelectTrigger>
                  <SelectContent>
                    {m.locations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Planned for" htmlFor="ins-on">
                <Input id="ins-on" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
              </Field>
              <Field label="Lot size (pieces)" htmlFor="ins-lot">
                <Input id="ins-lot" inputMode="numeric" value={theLot} onChange={(e) => setLot(e.target.value)} />
              </Field>
            </div>

            <p aria-live="polite" className="text-sm text-muted-foreground">
              {plan ? (
                <>
                  Sampling plan: code letter <span className="font-mono font-semibold">{plan.codeLetter}</span>, check{" "}
                  <span data-numeric className="font-mono font-semibold">{plan.sampleSize}</span> pieces, accept up to{" "}
                  <span data-numeric className="font-mono font-semibold">{plan.accept}</span>, reject at{" "}
                  <span data-numeric className="font-mono font-semibold">{plan.reject}</span>.
                </>
              ) : (
                "Enter the lot size to see the sampling plan."
              )}
            </p>

            {error ? <FieldError>{error}</FieldError> : null}
            <div className="flex gap-2">
              <Button onClick={() => void save()} loading={create.isPending}>
                Plan inspection
              </Button>
              <Button variant="outline" asChild>
                <Link href="/making/inspections">Cancel</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

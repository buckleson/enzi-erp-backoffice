"use client";

import { COUNT_TYPE_LABELS, canCountAt } from "@enzi/domain/stock/count";
import { WEEKDAY_LABELS, countPlanProblems, nextDue, type CountPlan } from "@enzi/domain/stock/count-plan";
import { localToday } from "@enzi/domain/dates";
import { Button, DataTable, Field, formatDate, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from "@enzi/ui";
import { useState, type ComponentProps } from "react";
import { useSession } from "@/src/data/session";
import { PageHeader } from "@/src/shell/page-header";
import { locationHooks, ALL as PLACES } from "../locations/data";
import { ALL, countPlanHooks } from "./data";

const back = { label: "Stock · Counts", href: "/stock/counts" };
type Kind = CountPlan["frequency"]["kind"];

export function CountPlans() {
  const { user, users, can } = useSession();
  const { data, isPending } = countPlanHooks.useList(ALL);
  const places = locationHooks.useList(PLACES).data?.items ?? [];
  const create = countPlanHooks.useCreate();
  const update = countPlanHooks.useUpdate();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [locationId, setLocationId] = useState("");
  const [kind, setKind] = useState<Kind>("weekly");
  const [weekday, setWeekday] = useState(1);
  const [zones, setZones] = useState<string[]>([]);
  const [counterId, setCounterId] = useState("");
  const [active, setActive] = useState(true);
  const [problems, setProblems] = useState<string[]>([]);

  const plans = (data?.items ?? []).filter((p) => user.role !== "store" || p.locationId === user.locationId);
  const place = (id: string) => places.find((l) => l.id === id);
  const mayEdit = (p: Pick<CountPlan, "locationId">) => can("stock.count") && canCountAt(user, p.locationId);
  const today = localToday();

  const open = (p?: CountPlan) => {
    setEditing(p?.id ?? "new");
    setLocationId(p?.locationId ?? (user.role === "store" ? (user.locationId ?? "") : ""));
    setKind(p?.frequency.kind ?? "weekly");
    setWeekday(p?.frequency.kind === "weekly" ? p.frequency.weekday : 1);
    setZones(Array.isArray(p?.scope) ? p.scope : []);
    setCounterId(p?.counterId ?? "");
    setActive(p?.active ?? true);
    setProblems([]);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const frequency = kind === "weekly" ? { kind, weekday } : { kind };
    const scope = kind === "weekly" ? zones : "full";
    const found = countPlanProblems({ locationId, scope, frequency, counterId });
    if (found.length > 0) return setProblems(found);
    const body = { locationId, scope: scope as CountPlan["scope"], frequency: frequency as CountPlan["frequency"], counterId, active };
    if (editing === "new") await create.mutateAsync(body);
    else await update.mutateAsync({ id: editing as string, patch: body });
    toast.success("Count plan saved.");
    setEditing(null);
  };

  const columns: ComponentProps<typeof DataTable<CountPlan>>["columns"] = [
    { id: "place", header: "Place", accessorFn: (p) => place(p.locationId)?.name ?? p.locationId },
    { id: "scope", header: "Count", accessorFn: (p) => (p.scope === "full" ? COUNT_TYPE_LABELS.full : `${COUNT_TYPE_LABELS.section}: ${p.scope.join(", ")}`) },
    {
      id: "freq",
      header: "How often",
      accessorFn: (p) => (p.frequency.kind === "weekly" ? `Every ${WEEKDAY_LABELS[p.frequency.weekday - 1]}` : "Each quarter"),
    },
    { id: "counter", header: "Counter", accessorFn: (p) => users.find((u) => u.id === p.counterId)?.name ?? "" },
    { id: "next", header: "Next due", accessorFn: (p) => (p.active ? nextDue(p, today) : ""), cell: ({ getValue }) => (getValue<string>() ? formatDate(getValue<string>()) : "Paused") },
    {
      id: "edit",
      header: "",
      cell: ({ row }) =>
        mayEdit(row.original) ? (
          <Button size="sm" variant="outline" aria-label={`Edit plan for ${place(row.original.locationId)?.name ?? row.original.locationId}`} onClick={() => open(row.original)}>
            Edit
          </Button>
        ) : null,
    },
  ];

  const countable = places.filter((l) => (l.kind === "warehouse" || l.kind === "store") && canCountAt(user, l.id));
  const binZones = (place(locationId)?.zones ?? []).filter((z) => (place(locationId)?.bins ?? []).some((b) => b.zone === z.code));
  const counters = users.filter((u) => u.status === "active" && canCountAt(u, locationId));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Stock"
        title="Count plans"
        subtitle="Counts are planned for you when they come due, each time the Counts page opens."
        back={back}
        actions={can("stock.count") && editing === null ? <Button onClick={() => open()}>Add a plan</Button> : undefined}
      />
      <DataTable data={plans} columns={columns} caption={`${plans.length} ${plans.length === 1 ? "plan" : "plans"}`} loading={isPending} emptyText="No count plans yet." />
      {editing !== null && (
        <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-4" aria-label="Count plan">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Place" htmlFor="pl-place">
              <Select value={locationId} onValueChange={(v) => { setLocationId(v); setZones([]); setCounterId(""); }}>
                <SelectTrigger id="pl-place">
                  <SelectValue placeholder="Choose a place" />
                </SelectTrigger>
                <SelectContent>
                  {countable.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="How often" htmlFor="pl-kind">
              <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
                <SelectTrigger id="pl-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Every week (section count)</SelectItem>
                  <SelectItem value="quarterly">Each quarter (full count)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {kind === "weekly" && (
              <Field label="Weekday" htmlFor="pl-day">
                <Select value={String(weekday)} onValueChange={(v) => setWeekday(Number(v))}>
                  <SelectTrigger id="pl-day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_LABELS.map((d, i) => (
                      <SelectItem key={d} value={String(i + 1)}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Counter" htmlFor="pl-counter">
              <Select value={counterId} onValueChange={setCounterId}>
                <SelectTrigger id="pl-counter">
                  <SelectValue placeholder="Choose who counts" />
                </SelectTrigger>
                <SelectContent>
                  {counters.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {kind === "weekly" && binZones.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-[13px] font-semibold">Zones to count</legend>
              {binZones.map((z) => (
                <label key={z.code} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={zones.includes(z.code)} onChange={(e) => setZones((zs) => (e.target.checked ? [...zs, z.code] : zs.filter((c) => c !== z.code)))} />
                  {z.name}
                </label>
              ))}
            </fieldset>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>
          {problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm text-destructive">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Button type="submit" loading={create.isPending || update.isPending}>
              Save plan
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

"use client";

import { approve, newVersion, returnToDraft, submit, type TechPack, type TechPackPatch } from "@enzi/domain/production/tech-pack";
import { SAMPLE_STAGE_LABELS } from "@enzi/domain/procurement/sample";
import type { Result } from "@enzi/domain/procurement/requisition";
import {
  Button,
  Card,
  CardContent,
  DataTable,
  DetailPanel,
  EmptyState,
  HistoryTimeline,
  SegmentedControl,
  Skeleton,
  StatusPill,
  formatINR,
  statusTone,
  toast,
} from "@enzi/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { useSession } from "@/src/data/session";
import { editHref, recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { sampleHooks, sampleState } from "../../buying/samples/data";
import { useMasters } from "../../buying/masters";
import { useActor } from "../../buying/requisitions/ctx";
import { ReasonDialog, timelineEntries } from "../../buying/requisitions/shared";
import { ALL, stylesHooks } from "../../stock/styles/data";
import { CostSheet } from "./cost-sheet";
import { PACK_STATUS_LABELS, PACK_STATUS_TONES, techPackHooks, techPackRepo, versionLabel } from "./data";

const TABS = [
  { value: "spec", label: "Spec & measurements" },
  { value: "bom", label: "BOM" },
  { value: "cost", label: "Cost sheet" },
  { value: "versions", label: "Versions & history" },
  { value: "samples", label: "Samples" },
];

const link = "font-mono text-primary-text underline";

export function TechPackDetail({ id }: { id: string }) {
  const { material, materialLabel } = useMasters();
  const router = useRouter();
  const { can } = useSession();
  const { ctx } = useActor();
  const [tab, setTab] = useState("spec");
  const busy = useRef(false);
  const q = techPackHooks.useOne(id);
  const packs = techPackHooks.useList(ALL);
  const style = stylesHooks.useOne(q.data?.styleId);
  const samples = sampleHooks.useList(ALL);
  const update = techPackHooks.useUpdate();
  const create = techPackHooks.useCreate();

  if (q.isPending) return <Skeleton className="h-40 w-full" />;
  const pack = q.data;
  if (!pack) {
    return (
      <EmptyState
        title="We could not find that tech pack."
        description="It may have been removed when the demo data was reset."
        action={
          <Button asChild variant="outline">
            <Link href="/making/tech-packs">Back to tech packs</Link>
          </Button>
        }
      />
    );
  }

  const styleName = style.data?.name ?? pack.styleId;
  const sizes = style.data?.sizes ?? Object.keys(pack.poms[0]?.values ?? {});
  const versions = (packs.data?.items ?? []).filter((t) => t.styleId === pack.styleId).sort((a, b) => b.version - a.version);
  const open = versions.some((t) => t.status === "draft" || t.status === "in-review");
  const canNew = can("techpack.edit") && packs.isSuccess && !open && versions[0]?.status === "approved" && versions[0].id === pack.id;

  /** One action at a time: a second click while one is running does nothing. */
  const run = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } finally {
      busy.current = false;
    }
  };
  const apply = (r: Result<TechPackPatch>, message: string) =>
    run(async () => {
      if (!r.ok) return void toast(r.error);
      await update.mutateAsync({ id: pack.id, patch: r.patch });
      toast(message);
    });
  const doApprove = () =>
    run(async () => {
      const fresh = (await techPackRepo.list({ pageSize: 10_000 })).items;
      const r = approve(pack, fresh, ctx());
      if (!r.ok) return void toast(r.error);
      await update.mutateAsync({ id: pack.id, patch: r.patch.approved });
      if (r.patch.superseded) await update.mutateAsync({ id: r.patch.superseded.id, patch: r.patch.superseded.patch });
      toast(`${pack.number} is approved.`);
    });
  const doNewVersion = () =>
    run(async () => {
      const fresh = (await techPackRepo.list({ pageSize: 10_000 })).items;
      const r = newVersion(fresh, pack.styleId, ctx());
      if (!r.ok) return void toast(r.error);
      const made = await create.mutateAsync(r.patch);
      toast(`${made.number} is started as version ${made.version}.`);
      router.push(editHref("tech-packs", made.id));
    });

  const draft = pack.status === "draft";
  const mine = (slug: string) => `Version ${pack.version} of ${styleName} ${slug}`;

  return (
    <>
      <PageHeader
        eyebrow="Making"
        title={`${styleName} ${versionLabel(pack)}`}
        subtitle={
          pack.status === "approved"
            ? "Approved: production can start from this version. It is read-only."
            : pack.status === "superseded"
              ? "A newer version has replaced this one. It is kept for the record."
              : pack.status === "in-review"
                ? "Waiting for the founder to approve or send it back."
                : "A draft: the designer is still working on it."
        }
        back={{ label: "Tech packs", href: "/making/tech-packs" }}
        actions={
          <>
            {draft && can("techpack.edit") && (
              <>
                <Button asChild variant="outline">
                  <Link href={editHref("tech-packs", pack.id)}>Edit the draft</Link>
                </Button>
                <Button onClick={() => void apply(submit(pack, ctx()), `${pack.number} is sent for approval.`)}>Send for approval</Button>
              </>
            )}
            {pack.status === "in-review" && can("techpack.approve") && (
              <>
                <Button onClick={() => void doApprove()}>Approve</Button>
                <ReasonDialog
                  trigger={<Button variant="outline">Return with comment</Button>}
                  title="Send this tech pack back?"
                  description="The comment goes to the designer so they know what to change."
                  confirmLabel="Return to draft"
                  onConfirm={(why) => void apply(returnToDraft(pack, why, ctx()), `${pack.number} is back with the designer.`)}
                />
              </>
            )}
            {canNew && <Button onClick={() => void doNewVersion()}>New version</Button>}
          </>
        }
      />
      <p className="mt-3 flex items-center gap-2 text-sm">
        <StatusPill tone={PACK_STATUS_TONES[pack.status]}>{PACK_STATUS_LABELS[pack.status]}</StatusPill>
        <span className="font-mono">{pack.number}</span>
      </p>
      <div className="mt-6">
        <SegmentedControl options={TABS} value={tab} onValueChange={setTab} aria-label="Tech pack views" />
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          {tab === "spec" && (
            <div className="flex flex-col gap-4">
              <Card>
                <CardContent className="pt-6">
                  <h2 className="mb-2 font-display text-base font-semibold">Construction notes</h2>
                  <p className="text-sm whitespace-pre-line">{pack.constructionNotes || "No construction notes yet."}</p>
                </CardContent>
              </Card>
              <DataTable
                caption={mine("measurements in cm")}
                data={pack.poms}
                emptyText="No measurements yet."
                columns={[
                  { accessorKey: "code", header: "Point", cell: ({ row }) => <span className="font-mono">{row.original.code}</span> },
                  { accessorKey: "name", header: "Measurement" },
                  { id: "tol", header: "Tolerance", accessorFn: (p) => p.tolerance, cell: ({ row }) => `± ${row.original.tolerance} cm`, meta: { numeric: true } },
                  ...sizes.map((s) => ({ id: s, header: s, accessorFn: (p: TechPack["poms"][number]) => p.values[s] ?? "", meta: { numeric: true } })),
                ]}
              />
            </div>
          )}
          {tab === "bom" && (
            <DataTable
              caption={mine("materials per garment")}
              data={pack.bom}
              emptyText="No materials yet."
              columns={[
                {
                  id: "material",
                  header: "Material",
                  accessorFn: (b) => materialLabel(b.materialId) + (material(b.materialId)?.kind === "semi-finished" ? " · semi-finished" : ""),
                },
                { id: "qty", header: "Per garment", accessorFn: (b) => b.qtyPerGarment, meta: { numeric: true } },
                { accessorKey: "uom", header: "Unit" },
                { id: "shrinkage", header: "Shrinkage", accessorFn: (b) => (b.shrinkagePct ? `${b.shrinkagePct} %` : ""), meta: { numeric: true } },
                {
                  id: "colour",
                  header: "Colour",
                  accessorFn: (b) => (b.colourCode ? (style.data?.colours.find((c) => c.code === b.colourCode)?.name ?? b.colourCode) : "All colours"),
                },
              ]}
            />
          )}
          {tab === "cost" && <CostSheet pack={pack} style={style.data ?? undefined} />}
          {tab === "versions" && (
            <div className="flex flex-col gap-6">
              <DataTable
                caption={`Every version of ${styleName}`}
                data={versions}
                loading={packs.isPending}
                columns={[
                  {
                    id: "version",
                    header: "Version",
                    accessorFn: (t) => t.version,
                    cell: ({ row }) => (
                      <Link href={recordHref("tech-packs", row.original.id)} className={link}>
                        {versionLabel(row.original)}
                      </Link>
                    ),
                  },
                  { accessorKey: "number", header: "Number" },
                  {
                    id: "status",
                    header: "Status",
                    accessorFn: (t) => PACK_STATUS_LABELS[t.status],
                    cell: ({ row }) => <StatusPill tone={PACK_STATUS_TONES[row.original.status]}>{PACK_STATUS_LABELS[row.original.status]}</StatusPill>,
                  },
                  { accessorKey: "changeNote", header: "What changed" },
                ]}
              />
              <HistoryTimeline className="max-w-3xl" title={`History of ${versionLabel(pack)}`} entries={timelineEntries(pack.history)} />
            </div>
          )}
          {tab === "samples" && (
            <DataTable
              caption={`Samples of ${styleName}`}
              data={(samples.data?.items ?? []).filter((s) => !!style.data && material(s.materialId)?.styleCode === style.data.code)}
              loading={samples.isPending}
              emptyText="No sample has been asked for this style yet."
              columns={[
                {
                  accessorKey: "number",
                  header: "Number",
                  cell: ({ row }) => (
                    <Link href={recordHref("samples", row.original.id)} className={`${link} font-semibold`}>
                      {row.original.number}
                    </Link>
                  ),
                },
                { id: "stage", header: "Stage", accessorFn: (s) => (s.stage ? SAMPLE_STAGE_LABELS[s.stage] : "") },
                { id: "version", header: "Tech-pack version", accessorFn: (s) => (s.techPackVersion ? `v${s.techPackVersion}` : "") },
                {
                  id: "status",
                  header: "Status",
                  accessorFn: (s) => sampleState(s),
                  cell: ({ row }) => {
                    const label = sampleState(row.original);
                    return <StatusPill tone={label.startsWith("Awaiting") ? "amber" : statusTone(label)}>{label}</StatusPill>;
                  },
                },
              ]}
            />
          )}
        </div>
        <DetailPanel
          title="Details"
          items={[
            { label: "Style", value: styleName },
            { label: "Version", value: versionLabel(pack) },
            { label: "Cut-make-trim rate", value: `${pack.currency} ${pack.cmtRate}` },
            ...(pack.targetCost !== undefined ? [{ label: "Target cost", value: pack.currency === "INR" ? formatINR(pack.targetCost) : `${pack.currency} ${pack.targetCost}` }] : []),
            ...(pack.changeNote ? [{ label: "Change note", value: pack.changeNote }] : []),
          ]}
        />
      </div>
    </>
  );
}

"use client";

import { createTechPack } from "@enzi/domain/production/tech-pack";
import type { Style } from "@enzi/domain/product/style";
import { Button, DataTable, ErrorState, FilterChips, StatusPill, toast } from "@enzi/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { useSession } from "@/src/data/session";
import { editHref, recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useActor } from "../../buying/requisitions/ctx";
import { ALL, stylesHooks } from "../../stock/styles/data";
import { PACK_STATUS_LABELS, PACK_STATUS_TONES, techPackHooks, serial, techPackRepo, versionLabel } from "./data";

const GROUPS = [
  { value: "all", label: "All styles" },
  { value: "with", label: "With a tech pack" },
  { value: "without", label: "No tech pack yet" },
];

export function TechPackList() {
  const router = useRouter();
  const { can } = useSession();
  const { ctx } = useActor();
  const busy = useRef(false);
  const [group, setGroup] = useState("all");
  const packs = techPackHooks.useList(ALL);
  const styles = stylesHooks.useList(ALL);
  const create = techPackHooks.useCreate();
  const all = packs.data?.items ?? [];
  const packsOf = (styleId: string) => all.filter((t) => t.styleId === styleId).sort((a, b) => a.version - b.version);
  const rows = (styles.data?.items ?? [])
    .filter((s) => (group === "all" ? true : group === "with" ? packsOf(s.id).length > 0 : packsOf(s.id).length === 0))
    .sort((a, b) => Number(packsOf(b.id).length > 0) - Number(packsOf(a.id).length > 0) || a.name.localeCompare(b.name));
  const waiting = all.filter((t) => t.status === "in-review").length;

  const first = async (style: Style) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const done = await serial(async () => {
        const fresh = (await techPackRepo.list({ pageSize: 10_000 })).items;
        const r = createTechPack(fresh, style.id, { constructionNotes: "", changeNote: "First release.", poms: [], bom: [], cmtRate: 0, currency: "INR", attachments: [] }, ctx());
        return r.ok ? { ok: true as const, made: await create.mutateAsync(r.patch) } : r;
      });
      if (!done.ok) return void toast(done.error);
      toast(`${done.made.number} is started for ${style.name}.`);
      router.push(editHref("tech-packs", done.made.id));
    } finally {
      busy.current = false;
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Making"
        title={packs.isSuccess ? (waiting === 0 ? "No tech pack is waiting for approval" : `${waiting} waiting for the founder`) : "Tech packs"}
        subtitle="The tech pack says how a style is made: measurements, materials and the cut-make-trim rate. Production starts from the approved version."
      />
      <div className="mt-6 flex flex-col gap-4">
        <FilterChips aria-label="Show styles" options={GROUPS} value={group} onValueChange={setGroup} />
        {packs.isError || styles.isError ? (
          <ErrorState message="The tech packs could not be loaded." onRetry={() => void Promise.all([packs.refetch(), styles.refetch()])} />
        ) : (
          <DataTable
            caption="Styles and their tech-pack versions"
            data={rows}
            loading={packs.isPending || styles.isPending}
            searchable
            emptyText="No style matches."
            columns={[
              { id: "style", header: "Style", accessorFn: (s) => `${s.code} ${s.name}`, cell: ({ row: { original: s } }) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{s.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                </span>
              ) },
              {
                id: "versions",
                header: "Versions",
                enableSorting: false,
                accessorFn: (s) => packsOf(s.id).map((t) => `${versionLabel(t)} ${PACK_STATUS_LABELS[t.status]}`).join(" "),
                cell: ({ row: { original: s } }) => {
                  const mine = packsOf(s.id);
                  if (mine.length === 0) {
                    return can("techpack.edit") ? (
                      <Button size="sm" variant="outline" loading={create.isPending} onClick={() => void first(s)}>
                        Create first tech pack
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">No tech pack yet</span>
                    );
                  }
                  return (
                    <span className="flex flex-wrap gap-1.5">
                      {mine.map((t) => (
                        <Link key={t.id} href={recordHref("tech-packs", t.id)} aria-label={`${s.name} ${versionLabel(t)}, ${PACK_STATUS_LABELS[t.status]}`}>
                          <StatusPill tone={PACK_STATUS_TONES[t.status]}>
                            {versionLabel(t)} · {PACK_STATUS_LABELS[t.status]}
                          </StatusPill>
                        </Link>
                      ))}
                    </span>
                  );
                },
              },
            ]}
          />
        )}
      </div>
    </>
  );
}

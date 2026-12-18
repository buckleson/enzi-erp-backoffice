"use client";

import type { ReorderLevel } from "@enzi/domain/procurement/suggested-buy";
import { Button, ConfirmDialog, DataTable, ErrorState, toast } from "@enzi/ui";
import { useEffect, useRef, useState, type MouseEvent } from "react";

import { useLogActivity } from "@/src/data/activity";
import { useSession } from "@/src/data/session";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../masters";
import { LevelDialog, type LevelValues } from "./level-dialog";
import { reorderLevelHooks } from "./data";

const ALL = { pageSize: 10_000 } as const;
const num = (n: number) => n.toLocaleString("en-IN");

export function LevelsPage() {
  const m = useMasters();
  const levels = reorderLevelHooks.useList(ALL);
  const create = reorderLevelHooks.useCreate();
  const update = reorderLevelHooks.useUpdate();
  const remove = reorderLevelHooks.useRemove();
  const { user, can } = useSession();
  const log = useLogActivity();
  const [editing, setEditing] = useState<ReorderLevel | "new" | null>(null);
  const [removing, setRemoving] = useState<ReorderLevel | null>(null);
  const manage = can("stockLevels.manage");
  const items = levels.data?.items ?? [];

  // A state-opened dialog has no trigger, so remember the button that opened it and give it focus back on close.
  const opener = useRef<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const open = editing !== null || removing !== null;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) {
      // The table may have re-rendered the opener, so find it again by its label.
      const t = setTimeout(() => {
        const again = opener.current ? [...document.querySelectorAll<HTMLElement>("button[aria-label]")].find((b) => b.getAttribute("aria-label") === opener.current) : undefined;
        (again ?? addButton.current)?.focus();
      }, 0);
      wasOpen.current = false;
      return () => clearTimeout(t);
    }
    wasOpen.current = open;
  }, [open]);
  const from = (e: MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget.getAttribute("aria-label");
  };

  const materials = m.materials.map((x) => ({ id: x.id, label: `${x.code} · ${m.materialLabel(x.id)}`, uom: x.uom }));
  const places = m.locations.filter((l) => l.kind === "warehouse" && l.status !== "inactive");
  const code = (id: string) => m.material(id)?.code ?? m.materialLabel(id);
  const placeName = (id: string) => m.location(id)?.name ?? id;
  const unitOf = (id: string) => m.material(id)?.uom ?? "";
  const record = (id: string, text: string) => log({ recordType: "buying-reorder-level", recordId: id, by: user.name, text });
  const range = (v: Pick<ReorderLevel, "materialId" | "locationId" | "min" | "max">) =>
    `${code(v.materialId)} at ${placeName(v.locationId)}: ${num(v.min)} to ${num(v.max)} ${unitOf(v.materialId)}`;

  const save = async (values: LevelValues) => {
    if (editing === "new" || editing === null) {
      const row = await create.mutateAsync(values);
      await record(row.id, `Set reorder level for ${range(values)}`);
    } else {
      await update.mutateAsync({ id: editing.id, patch: values });
      await record(editing.id, `Changed reorder level for ${range(values)}`);
    }
    toast("Reorder level saved.");
    setEditing(null);
  };

  const confirmRemove = async () => {
    if (!removing) return;
    await remove.mutateAsync(removing.id);
    await record(removing.id, `Removed reorder level for ${code(removing.materialId)} at ${placeName(removing.locationId)}`);
    toast("Reorder level removed.");
    setRemoving(null);
  };

  if (levels.isError) return <ErrorState message="The reorder levels could not be loaded." />;

  return (
    <>
      <PageHeader
        eyebrow="Buying"
        title="Reorder levels"
        subtitle="The least and most of each material a place should hold. Suggested buys uses them."
        back={{ label: "Back to Suggested buys", href: "/buying/suggested-buys" }}
        actions={manage ? <Button ref={addButton} onClick={(e) => { from(e); setEditing("new"); }}>Add level</Button> : undefined}
      />
      {!manage && <p className="mt-4 text-sm text-muted-foreground">You can view this but not change it.</p>}
      <div className="mt-6">
        <DataTable
          caption="Reorder levels"
          searchable
          loading={levels.isPending || m.loading}
          data={items}
          emptyText="No reorder levels yet."
          columns={[
            { id: "material", header: "Material", accessorFn: (l) => `${code(l.materialId)} · ${m.materialLabel(l.materialId)}` },
            { id: "place", header: "Place", accessorFn: (l) => placeName(l.locationId) },
            { id: "min", header: "Min", meta: { numeric: true }, accessorFn: (l) => l.min, cell: ({ row: { original: l } }) => num(l.min) },
            { id: "max", header: "Max", meta: { numeric: true }, accessorFn: (l) => l.max, cell: ({ row: { original: l } }) => num(l.max) },
            { id: "unit", header: "Unit", accessorFn: (l) => unitOf(l.materialId) },
            ...(manage
              ? [
                  {
                    id: "actions",
                    header: "Actions",
                    cell: ({ row: { original: l } }: { row: { original: ReorderLevel } }) => {
                      const label = `${code(l.materialId)} at ${placeName(l.locationId)}`;
                      return (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" aria-label={`Edit ${label}`} onClick={(e) => { from(e); setEditing(l); }}>Edit</Button>
                          <Button size="sm" variant="outline" aria-label={`Remove ${label}`} onClick={(e) => { from(e); setRemoving(l); }}>Remove</Button>
                        </div>
                      );
                    },
                  },
                ]
              : []),
          ]}
        />
      </div>
      {editing && (
        <LevelDialog
          existing={editing === "new" ? undefined : editing}
          levels={items}
          materials={materials}
          places={places}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove the level for ${removing ? `${code(removing.materialId)} at ${placeName(removing.locationId)}` : ""}?`}
        description="Suggested buys stops proposing this material for this place. You can add the level again."
        confirmLabel="Remove"
        destructive
        onConfirm={confirmRemove}
      />
    </>
  );
}

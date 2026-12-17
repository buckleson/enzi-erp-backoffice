"use client";

import {
  activeStylesUnder,
  isPickable,
  retireBlocker,
  type Department,
  type Division,
  type Level,
  type LevelKind,
  type Section,
} from "@enzi/domain/product/hierarchy";
import { Button, Card, CardContent, ConfirmDialog, EmptyState, StatusPill, toast } from "@enzi/ui";
import { useState } from "react";
import { useLogActivity } from "@/src/data/activity";
import { useSession } from "@/src/data/session";
import { PageHeader } from "@/src/shell/page-header";
import { ALL, stylesHooks } from "../styles/data";
import { departmentHooks, divisionHooks, sectionHooks, useProductTree } from "./data";
import { FieldsSection } from "./fields-section";
import { LevelDialog, type DepartmentValues, type DivisionValues, type LevelValues, type SectionValues } from "./level-dialog";

type Editing = { kind: LevelKind; parentId?: string; existing?: Division | Section | Department };
type Row = Division | Section | Department;

export function SetupPage() {
  const tree = useProductTree();
  const { data: styleData } = stylesHooks.useList(ALL);
  const styles = styleData?.items ?? [];
  const { user, can } = useSession();
  const log = useLogActivity();
  const createDivision = divisionHooks.useCreate();
  const createSection = sectionHooks.useCreate();
  const createDepartment = departmentHooks.useCreate();
  const updateDivision = divisionHooks.useUpdate();
  const updateSection = sectionHooks.useUpdate();
  const updateDepartment = departmentHooks.useUpdate();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [retiring, setRetiring] = useState<(Level & { name: string }) | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const manage = can("style.manage");

  const record = (kind: LevelKind, id: string, text: string) => log({ recordType: `product-${kind}`, recordId: id, by: user.name, text });

  const lockedFor = (e: Editing) => {
    if (!e.existing) return false;
    const deptIds = new Set(
      e.kind === "department" ? [e.existing.id] : tree.departments.filter((d) => d.sectionId === e.existing?.id).map((d) => d.id),
    );
    return styles.some((s) => s.departmentId !== undefined && deptIds.has(s.departmentId));
  };

  const save = async (e: Editing, values: LevelValues) => {
    const { existing, kind } = e;
    let id = existing?.id ?? "";
    if (existing) {
      if (kind === "division") await updateDivision.mutateAsync({ id, patch: values as DivisionValues });
      else if (kind === "section") await updateSection.mutateAsync({ id, patch: values as SectionValues });
      else await updateDepartment.mutateAsync({ id, patch: values as DepartmentValues });
    } else if (kind === "division") {
      id = (await createDivision.mutateAsync({ ...(values as DivisionValues), status: "active" })).id;
    } else if (kind === "section") {
      id = (await createSection.mutateAsync({ ...(values as SectionValues), status: "active", divisionId: e.parentId as string })).id;
    } else {
      id = (await createDepartment.mutateAsync({ ...(values as DepartmentValues), status: "active", sectionId: e.parentId as string })).id;
    }
    await record(kind, id, `${existing ? "Edited" : "Added"} ${kind} ${values.name}`);
    toast(`${values.name} is saved.`);
    setEditing(null);
  };

  const setStatus = async (kind: LevelKind, row: Row, status: "active" | "retired") => {
    const patch = { status };
    if (kind === "division") await updateDivision.mutateAsync({ id: row.id, patch });
    else if (kind === "section") await updateSection.mutateAsync({ id: row.id, patch });
    else await updateDepartment.mutateAsync({ id: row.id, patch });
    await record(kind, row.id, `${status === "retired" ? "Retired" : "Brought back"} ${kind} ${row.name}`);
  };

  const confirmRetire = async () => {
    if (!retiring) return;
    const blocker = retireBlocker(retiring, tree, styles);
    if (blocker) setRefusal(`${retiring.name} cannot be retired. ${blocker}`);
    else {
      setRefusal(null);
      await setStatus(retiring.kind, [...tree.divisions, ...tree.sections, ...tree.departments].find((r) => r.id === retiring.id) as Row, "retired");
    }
    setRetiring(null);
  };

  const actions = (kind: LevelKind, row: Row, parentName?: string) => {
    if (!manage) return null;
    const level = { kind, id: row.id };
    const note = row.status === "active" && !isPickable(level, tree) ? `Its ${parentName} is retired` : null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {note && <span className="text-sm text-muted-foreground">{note}</span>}
        {kind !== "department" && (
          <Button size="sm" variant="outline" onClick={() => setEditing({ kind: kind === "division" ? "section" : "department", parentId: row.id })}>
            {kind === "division" ? "Add section" : "Add department"}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setEditing({ kind, existing: row, parentId: "divisionId" in row ? row.divisionId : "sectionId" in row ? row.sectionId : undefined })}>
          Rename
        </Button>
        {row.status === "active" ? (
          <Button size="sm" variant="outline" onClick={() => { setRefusal(null); setRetiring({ ...level, name: row.name }); }}>
            Retire
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setStatus(kind, row, "active")}>
            Bring back
          </Button>
        )}
      </div>
    );
  };

  const head = (kind: LevelKind, row: Row, parentName?: string) => {
    const n = activeStylesUnder({ kind, id: row.id }, tree, styles);
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">{row.name}</span>
          <span className="text-sm text-muted-foreground">{n} active {n === 1 ? "style" : "styles"}</span>
          {row.status === "retired" && <StatusPill tone="neutral">Retired</StatusPill>}
        </div>
        {actions(kind, row, parentName)}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Stock"
        title="Product setup"
        subtitle="Divisions, sections and departments group your styles and set what a new style starts with."
        back={{ label: "Stock · Styles and sizes", href: "/stock/styles" }}
        actions={manage ? <Button onClick={() => setEditing({ kind: "division" })}>Add division</Button> : undefined}
      />
      {!manage && <p className="text-sm text-muted-foreground">You can view this but not change it.</p>}
      {refusal && <p role="alert" className="text-sm text-destructive">{refusal}</p>}
      {!tree.isPending && tree.divisions.length === 0 && <EmptyState title="No divisions yet." description="Add a division to start." />}
      <ul className="flex flex-col gap-4">
        {tree.divisions.map((div) => (
          <li key={div.id} aria-label={`Division ${div.name}`}>
            <Card>
              <CardContent className="flex flex-col gap-3">
                {head("division", div)}
                <ul className="flex flex-col gap-3 border-l pl-4">
                  {tree.sections.filter((s) => s.divisionId === div.id).map((sec) => (
                    <li key={sec.id} aria-label={`Section ${sec.name}`} className="flex flex-col gap-2">
                      {head("section", sec, "division")}
                      <ul className="flex flex-col gap-2 border-l pl-4">
                        {tree.departments.filter((d) => d.sectionId === sec.id).map((dep) => (
                          <li key={dep.id} aria-label={`Department ${dep.name}`}>{head("department", dep, "section")}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      <FieldsSection tree={tree} styles={styles} />
      {editing && (
        <LevelDialog
          kind={editing.kind}
          existing={editing.existing}
          parentId={editing.parentId}
          tree={tree}
          locked={lockedFor(editing)}
          onSave={(v) => save(editing, v)}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={retiring !== null}
        onOpenChange={(open) => !open && setRetiring(null)}
        title={`Retire ${retiring?.name ?? ""}?`}
        description="It leaves the pickers for new styles. Styles already filed under it keep their department."
        confirmLabel="Retire"
        destructive
        onConfirm={confirmRetire}
      />
    </div>
  );
}

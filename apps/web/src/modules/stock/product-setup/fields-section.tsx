"use client";

import { definitionChangeBlocker, STANDARD_ATTRIBUTES, type AttributeDefinition } from "@enzi/domain/product/attributes";
import type { Style } from "@enzi/domain/product/style";
import { Button, Card, CardContent, StatusPill, toast } from "@enzi/ui";
import { useState } from "react";
import { useLogActivity } from "@/src/data/activity";
import { useSession } from "@/src/data/session";
import { fieldHooks, type useProductTree } from "./data";
import { FieldDialog, levelLabel, type FieldValues } from "./field-dialog";

const TYPE_LABELS = { text: "Text", number: "Number", date: "Date", pick: "Pick list" } as const;
const GROUPS = [...new Set(STANDARD_ATTRIBUTES.map((a) => a.group))];

type Props = { tree: ReturnType<typeof useProductTree>; styles: Style[] };

export function FieldsSection({ tree, styles }: Props) {
  const { user, can } = useSession();
  const log = useLogActivity();
  const create = fieldHooks.useCreate();
  const update = fieldHooks.useUpdate();
  const [editing, setEditing] = useState<{ existing?: AttributeDefinition } | null>(null);
  const manage = can("style.manage");
  const record = (id: string, text: string) => log({ recordType: "product-field", recordId: id, by: user.name, text });

  const save = async (existing: AttributeDefinition | undefined, values: FieldValues): Promise<string | null> => {
    let id = existing?.id ?? "";
    if (existing) {
      const blocker = definitionChangeBlocker(existing, { ...existing, ...values }, styles);
      if (blocker) return blocker;
      await update.mutateAsync({ id, patch: { ...values, options: values.options } });
    } else {
      id = (await create.mutateAsync({ ...values, status: "active" })).id;
    }
    await record(id, `${existing ? "Edited" : "Added"} field ${values.label}`);
    toast(`${values.label} is saved.`);
    setEditing(null);
    return null;
  };

  const setStatus = async (f: AttributeDefinition, status: "active" | "retired") => {
    await update.mutateAsync({ id: f.id, patch: { status } });
    await record(f.id, `${status === "retired" ? "Retired" : "Brought back"} field ${f.label}`);
  };

  return (
    <section aria-label="Fields" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold">Fields</h2>
          <p className="text-sm text-muted-foreground">What a style can record beyond its basics. Retired fields leave the forms; values already saved are kept.</p>
        </div>
        {manage && <Button onClick={() => setEditing({})}>Add field</Button>}
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h3 className="font-medium">Standard fields</h3>
          {GROUPS.map((g) => (
            <div key={g}>
              <p className="text-sm font-medium text-muted-foreground">{g}</p>
              <ul className="flex flex-col gap-1" aria-label={`Standard ${g}`}>
                {STANDARD_ATTRIBUTES.filter((a) => a.group === g).map((a) => {
                  const n = tree.departments.filter((d) => d.requiredKeys.includes(a.key)).length;
                  return (
                    <li key={a.key} className="flex flex-wrap items-center gap-2 text-sm">
                      <span>{a.label}</span>
                      <span className="text-muted-foreground">{TYPE_LABELS[a.type]}{a.appliesTo === "sku" ? " · Each SKU" : ""}</span>
                      <span className="text-muted-foreground">Required in {n} {n === 1 ? "department" : "departments"}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h3 className="font-medium">Your fields</h3>
          {tree.fields.length === 0 && <p className="text-sm text-muted-foreground">No fields of your own yet.</p>}
          <ul className="flex flex-col gap-3">
            {tree.fields.map((f) => (
              <li key={f.id} aria-label={`Field ${f.label}`} className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{f.label}</span>
                  <span className="text-muted-foreground">{TYPE_LABELS[f.type]}</span>
                  <span className="text-muted-foreground">{levelLabel(f.level, tree)}</span>
                  <span className="text-muted-foreground">{f.appliesTo === "sku" ? "Each SKU" : "The style"}</span>
                  <span className="text-muted-foreground">{f.required ? "Required" : "Optional"}</span>
                  {f.status === "retired" && <StatusPill tone="neutral">Retired</StatusPill>}
                </div>
                {manage && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing({ existing: f })}>Edit</Button>
                    {f.status === "active" ? (
                      <Button size="sm" variant="outline" onClick={() => setStatus(f, "retired")}>Retire</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setStatus(f, "active")}>Bring back</Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      {editing && (
        <FieldDialog existing={editing.existing} tree={tree} fields={tree.fields} onSave={(v) => save(editing.existing, v)} onClose={() => setEditing(null)} />
      )}
    </section>
  );
}

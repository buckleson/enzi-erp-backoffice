"use client";

import {
  AttributeDefinitionSchema,
  ATTRIBUTE_TYPES,
  keyOf,
  STANDARD_ATTRIBUTES,
  type AttributeDefinition,
  type AttributeType,
} from "@enzi/domain/product/attributes";
import { isPickable, type HierarchyTree } from "@enzi/domain/product/hierarchy";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@enzi/ui";
import { useState, type FormEvent } from "react";

export type FieldValues = Pick<AttributeDefinition, "key" | "label" | "type" | "options" | "level" | "appliesTo" | "required" | "group">;

const TYPE_LABELS: Record<AttributeType, string> = { text: "Text", number: "Number", date: "Date", pick: "Pick list" };
const GROUPS = [...new Set(STANDARD_ATTRIBUTES.map((a) => a.group))];

/** Every level as "Apparel · Men · Men tops", keyed "kind:id"; `ok` is false when it or a parent is retired. */
function allLevels(tree: HierarchyTree) {
  const div = (id: string) => tree.divisions.find((d) => d.id === id)?.name;
  const sec = (id: string) => tree.sections.find((s) => s.id === id);
  const ok = (kind: "division" | "section" | "department", id: string) => isPickable({ kind, id }, tree);
  return [
    ...tree.divisions.map((d) => ({ value: `division:${d.id}`, label: d.name, ok: ok("division", d.id) })),
    ...tree.sections.map((s) => ({ value: `section:${s.id}`, label: `${div(s.divisionId)} · ${s.name}`, ok: ok("section", s.id) })),
    ...tree.departments.map((d) => {
      const s = sec(d.sectionId);
      return { value: `department:${d.id}`, label: `${s && div(s.divisionId)} · ${s?.name} · ${d.name}`, ok: ok("department", d.id) };
    }),
  ];
}

export const levelLabel = (level: AttributeDefinition["level"], tree: HierarchyTree) =>
  level.kind === "all" ? "All products" : (allLevels(tree).find((o) => o.value === `${level.kind}:${level.id}`)?.label ?? "Unknown level");

type Props = {
  existing?: AttributeDefinition;
  tree: HierarchyTree;
  fields: AttributeDefinition[];
  /** Returns a sentence when the save is refused, else null. */
  onSave: (values: FieldValues) => Promise<string | null>;
  onClose: () => void;
};

export function FieldDialog({ existing, tree, fields, onSave, onClose }: Props) {
  const [label, setLabel] = useState(existing?.label ?? "");
  const [type, setType] = useState<AttributeType>(existing?.type ?? "text");
  const [options, setOptions] = useState((existing?.options ?? []).join("\n"));
  const [level, setLevel] = useState(existing && existing.level.kind !== "all" ? `${existing.level.kind}:${existing.level.id}` : "all");
  const [appliesTo, setAppliesTo] = useState<"style" | "sku">(existing?.appliesTo ?? "style");
  const [required, setRequired] = useState(existing?.required ?? false);
  const [group, setGroup] = useState(existing?.group ?? GROUPS[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const choices = allLevels(tree).filter((o) => o.ok || o.value === level);

  let key = existing?.key ?? "";
  let keyError: string | undefined;
  if (!existing) {
    try {
      key = keyOf(label);
    } catch (e) {
      keyError = e instanceof Error && label.trim() ? e.message : undefined;
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!label.trim()) next.label = "Enter a name for the field.";
    else if (keyError) next.label = keyError;
    else if (fields.some((f) => f.key === key && f.id !== existing?.id)) next.label = "Another field already has this key.";
    const list = type === "pick" ? options.split("\n").map((o) => o.trim()).filter(Boolean) : undefined;
    if (type === "pick" && (!list || list.length === 0)) next.options = "Add at least one option.";
    else if (list && new Set(list.map((o) => o.toLowerCase())).size !== list.length) next.options = "Each option must be different.";
    if (!group.trim()) next.group = "Enter a group.";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    const [kind, id] = level.split(":");
    const values: FieldValues = {
      key,
      label: label.trim(),
      type,
      ...(list ? { options: list } : {}),
      level: level === "all" ? { kind: "all" } : { kind: kind as "division" | "section" | "department", id },
      appliesTo,
      required,
      group: group.trim(),
    };
    const parsed = AttributeDefinitionSchema.safeParse({ id: "x", createdAt: "", updatedAt: "", status: "active", ...values });
    if (!parsed.success) {
      setErrors({ label: parsed.error.issues[0].message });
      return;
    }
    const refusal = await onSave(values);
    if (refusal) setErrors({ form: refusal });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle className="font-display text-base font-semibold">{existing ? "Edit field" : "Add field"}</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">A field you define shows on the style form for the level you pick.</DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Label" htmlFor="fd-label" error={errors.label} hint={key ? `Key: ${key}` : undefined}>
            <Input id="fd-label" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Type" htmlFor="fd-type">
            <Select value={type} onValueChange={(v) => setType(v as AttributeType)}>
              <SelectTrigger id="fd-type"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ATTRIBUTE_TYPES.map((t) => <SelectItem key={t} value={t}>{TYPE_LABELS[t]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {type === "pick" && (
            <Field label="Options" htmlFor="fd-options" hint="One option per line." error={errors.options}>
              <Textarea id="fd-options" value={options} onChange={(e) => setOptions(e.target.value)} />
            </Field>
          )}
          <Field label="Level" htmlFor="fd-level">
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger id="fd-level"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                {choices.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Applies to" htmlFor="fd-applies">
            <Select value={appliesTo} onValueChange={(v) => setAppliesTo(v as "style" | "sku")}>
              <SelectTrigger id="fd-applies"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="style">The style</SelectItem>
                <SelectItem value="sku">Each SKU</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Required" htmlFor="fd-required">
            <Select value={required ? "yes" : "no"} onValueChange={(v) => setRequired(v === "yes")}>
              <SelectTrigger id="fd-required"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="no">No</SelectItem>
                <SelectItem value="yes">Yes</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Group" htmlFor="fd-group" error={errors.group}>
            <Input id="fd-group" value={group} onChange={(e) => setGroup(e.target.value)} />
          </Field>
          {errors.form && <p role="alert" className="text-sm text-destructive">{errors.form}</p>}
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit">{existing ? "Save changes" : "Add field"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

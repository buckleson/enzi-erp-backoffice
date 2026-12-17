"use client";

import type { AttributeField } from "@enzi/domain/product/attributes";
import { Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@enzi/ui";

/** One input for a field, by its type: text, number, date or pick list. The value is the text shown; empty means not set. */
export function AttributeInput({
  field,
  value,
  error,
  onChange,
  idPrefix = "a",
}: {
  field: AttributeField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  idPrefix?: string;
}) {
  const id = `${idPrefix}-${field.key}`;
  return (
    <Field label={field.label} htmlFor={id} error={error}>
      {field.type === "pick" ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id}>
            <SelectValue placeholder={`Pick ${field.label}`} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          type={field.type === "date" ? "date" : "text"}
          inputMode={field.type === "number" ? "decimal" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

/** Fields in order, split by group (groups in order of first appearance). */
export function groupFields(fields: AttributeField[]): { group: string; fields: AttributeField[] }[] {
  const out: { group: string; fields: AttributeField[] }[] = [];
  for (const f of fields) {
    const g = out.find((x) => x.group === f.group);
    if (g) g.fields.push(f);
    else out.push({ group: f.group, fields: [f] });
  }
  return out;
}

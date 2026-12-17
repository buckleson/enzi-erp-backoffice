"use client";

import { checkValues, type AttributeField } from "@enzi/domain/product/attributes";
import type { Sku, Style } from "@enzi/domain/product/style";
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, toast } from "@enzi/ui";
import { useState, type FormEvent } from "react";
import { useLogActivity } from "@/src/data/activity";
import { useSession } from "@/src/data/session";
import { AttributeInput } from "../styles/attribute-inputs";
import { stylesHooks } from "../styles/data";

type Props = { style: Style; sku: Sku; fields: AttributeField[]; onClose: () => void };

/** Edit the SKU-level values of one SKU; they are stored on the style, keyed by the SKU id. */
export function SkuValuesDialog({ style, sku, fields, onClose }: Props) {
  const { user } = useSession();
  const update = stylesHooks.useUpdate();
  const log = useLogActivity();
  const saved = style.skuAttributes?.[sku.id] ?? {};
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(fields.map((f) => [f.key, saved[f.key] === undefined ? "" : String(saved[f.key])])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = checkValues(fields, values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    // Values of fields that no longer apply stay as they are.
    const next: Record<string, string | number> = { ...saved };
    for (const f of fields) {
      const v = values[f.key].trim();
      if (v === "") delete next[f.key];
      else next[f.key] = f.type === "number" ? Number(v) : v;
    }
    await update.mutateAsync({ id: style.id, patch: { skuAttributes: { ...style.skuAttributes, [sku.id]: next } } });
    await log({ recordType: "style", recordId: style.id, by: user.name, text: `Edited details of ${sku.code}` });
    toast(`Details of ${sku.code} are saved.`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle className="font-display text-base font-semibold">Edit details</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">{sku.code}</DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {fields.map((f) => (
            <AttributeInput
              key={f.key}
              field={f}
              idPrefix="sv"
              value={values[f.key]}
              error={errors[f.key]}
              onChange={(v) => setValues({ ...values, [f.key]: v })}
            />
          ))}
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit" loading={update.isPending}>Save details</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

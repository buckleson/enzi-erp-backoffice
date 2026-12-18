"use client";

import { reorderLevelProblems, type ReorderLevel } from "@enzi/domain/procurement/suggested-buy";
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
} from "@enzi/ui";
import { useRef, useState, type FormEvent } from "react";

export type LevelValues = Pick<ReorderLevel, "materialId" | "locationId" | "min" | "max">;

type Props = {
  /** The saved level being edited; absent when adding. */
  existing?: ReorderLevel;
  levels: readonly ReorderLevel[];
  materials: readonly { id: string; label: string; uom: string }[];
  places: readonly { id: string; name: string }[];
  onSave: (values: LevelValues) => Promise<void>;
  onClose: () => void;
};

export function LevelDialog({ existing, levels, materials, places, onSave, onClose }: Props) {
  const [materialId, setMaterialId] = useState(existing?.materialId ?? "");
  const [locationId, setLocationId] = useState(existing?.locationId ?? places[0]?.id ?? "");
  const [min, setMin] = useState(existing ? String(existing.min) : "");
  const [max, setMax] = useState(existing ? String(existing.max) : "");
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ material?: string; place?: string; min?: string; max?: string }>({});

  const taken = new Set(levels.filter((l) => l.id !== existing?.id && l.locationId === locationId).map((l) => l.materialId));
  const choices = materials.filter((m) => !taken.has(m.id));
  const unit = materials.find((m) => m.id === materialId)?.uom;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const next: LevelValues = {
      materialId,
      locationId,
      min: min.trim() === "" ? NaN : Number(min),
      max: max.trim() === "" ? NaN : Number(max),
    };
    const found: typeof errors = {};
    if (!materialId) found.material = "Pick a material.";
    if (!locationId) found.place = "Pick a place.";
    for (const p of reorderLevelProblems({ id: existing?.id ?? "new", ...next }, levels)) {
      if (/already has/.test(p)) found.material = p;
      else if (/maximum cannot/.test(p)) found.max = p;
      else found.min = p;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave(next);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle className="font-display text-base font-semibold">{existing ? "Edit reorder level" : "Add level"}</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Below the minimum, Suggested buys proposes enough to reach the maximum.
        </DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Place" htmlFor="rl-place" error={errors.place}>
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger id="rl-place"><SelectValue placeholder="Pick a place" /></SelectTrigger>
              <SelectContent>
                {places.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Material" htmlFor="rl-material" error={errors.material}>
            <Select value={materialId} onValueChange={setMaterialId}>
              <SelectTrigger id="rl-material"><SelectValue placeholder="Pick a material" /></SelectTrigger>
              <SelectContent>
                {choices.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label={unit ? `Minimum (${unit})` : "Minimum"} htmlFor="rl-min" error={errors.min}>
            <Input id="rl-min" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
          </Field>
          <Field label={unit ? `Maximum (${unit})` : "Maximum"} htmlFor="rl-max" error={errors.max}>
            <Input id="rl-max" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>{existing ? "Save changes" : "Add level"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

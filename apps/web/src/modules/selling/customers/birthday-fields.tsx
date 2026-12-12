"use client";

import { Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@enzi/ui";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "12 March" for a stored "MM-DD". */
export const birthdayText = (b: string) => `${Number(b.slice(3))} ${MONTHS[Number(b.slice(0, 2)) - 1]}`;

/** Optional day and month of birth; the pair is checked by `parseBirthday`. */
export function BirthdayFields({ idPrefix, day, month, onDay, onMonth }: { idPrefix: string; day: string; month: string; onDay: (v: string) => void; onMonth: (v: string) => void }) {
  return (
    <div className="flex items-end gap-3">
      <Field label="Birthday day" htmlFor={`${idPrefix}-day`} className="w-28">
        <Input id={`${idPrefix}-day`} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => onDay(e.target.value)} />
      </Field>
      <Field label="Birthday month" htmlFor={`${idPrefix}-month`} className="w-40">
        <Select value={month || "none"} onValueChange={(v) => onMonth(v === "none" ? "" : v)}>
          <SelectTrigger id={`${idPrefix}-month`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Not given</SelectItem>
            {MONTHS.map((m, i) => (
              <SelectItem key={m} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}

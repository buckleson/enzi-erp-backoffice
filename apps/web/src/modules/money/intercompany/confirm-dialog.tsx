"use client";

import { localToday } from "@enzi/domain/dates";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from "@enzi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useActor } from "../../buying/requisitions/ctx";
import { confirmIgst, confirmMarkup } from "./data";

/** Records what the adviser confirmed for the transfer markup: value, a note and the date. */
export function ConfirmDialog({ markup }: { markup?: number }) {
  const { ctx } = useActor();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [on, setOn] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (next: boolean) => {
    setOpen(next);
    setError("");
    if (next) {
      setValue(markup === undefined ? "" : String(markup));
      setNote("");
      setOn(localToday());
    }
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const r = await confirmMarkup(value.trim() === "" ? NaN : Number(value), note, on, ctx());
      if (!r.ok) return setError(r.error);
      await qc.invalidateQueries();
      toast("The transfer markup is confirmed.");
      show(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button size="sm">Confirm with adviser</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Confirm the transfer markup</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Journals posted from now on carry no placeholder flag. Journals already posted keep theirs.
        </DialogDescription>
        <Field label="Markup %" htmlFor="ic-markup">
          <Input id="ic-markup" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Note (who confirmed)" htmlFor="ic-note">
          <Input id="ic-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sathguru" />
        </Field>
        <Field label="Confirmed on" htmlFor="ic-on">
          <Input id="ic-on" value={on} onChange={(e) => setOn(e.target.value)} placeholder="YYYY-MM-DD" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => show(false)}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void confirm()}>
            Confirm
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type Yn = "yes" | "no" | "";
const BOOK_IDS = ["co-sg", "co-in"] as const;
const BOOK_LABEL = { "co-sg": "Singapore", "co-in": "India" } as const;

/** Records whether import IGST is recoverable in each book, with a note and the date. */
export function IgstDialog({ current }: { current: Record<string, boolean | undefined> }) {
  const { ctx } = useActor();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, Yn>>({});
  const [note, setNote] = useState("");
  const [on, setOn] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (next: boolean) => {
    setOpen(next);
    setError("");
    if (next) {
      setValues(Object.fromEntries(BOOK_IDS.map((id) => [id, current[id] === undefined ? "" : current[id] ? "yes" : "no"])));
      setNote("");
      setOn(localToday());
    }
  };
  const confirm = async () => {
    if (BOOK_IDS.some((id) => !values[id])) return setError("Answer yes or no for each book.");
    setBusy(true);
    try {
      const r = await confirmIgst({ "co-sg": values["co-sg"] === "yes", "co-in": values["co-in"] === "yes" }, note, on, ctx());
      if (!r.ok) return setError(r.error);
      await qc.invalidateQueries();
      toast("Import IGST is confirmed.");
      show(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Confirm import IGST
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Confirm import IGST</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Is the IGST paid on imports recoverable? Journals already posted keep their placeholder flag.
        </DialogDescription>
        {BOOK_IDS.map((id) => (
          <Field key={id} label={`${BOOK_LABEL[id]} book: recoverable`} htmlFor={`ic-igst-${id}`}>
            <Select value={values[id] ?? ""} onValueChange={(v) => setValues((p) => ({ ...p, [id]: v as Yn }))}>
              <SelectTrigger id={`ic-igst-${id}`}>
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        ))}
        <Field label="Note (who confirmed)" htmlFor="ic-igst-note">
          <Input id="ic-igst-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sathguru" />
        </Field>
        <Field label="Confirmed on" htmlFor="ic-igst-on">
          <Input id="ic-igst-on" value={on} onChange={(e) => setOn(e.target.value)} placeholder="YYYY-MM-DD" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => show(false)}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void confirm()}>
            Confirm
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

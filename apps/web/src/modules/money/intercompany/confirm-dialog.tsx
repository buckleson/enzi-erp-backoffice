"use client";

import { localToday } from "@enzi/domain/dates";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Input, toast } from "@enzi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useActor } from "../../buying/requisitions/ctx";
import { confirmMarkup } from "./data";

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

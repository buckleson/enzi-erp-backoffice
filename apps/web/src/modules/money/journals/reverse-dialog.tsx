"use client";

import { localToday } from "@enzi/domain/dates";
import { isReversed, reverseJournal, type Journal } from "@enzi/domain/finance/journal";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Input, Textarea, toast } from "@enzi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useActor } from "../../buying/requisitions/ctx";
import { postJournals } from "../data";

/** Reverses a posted journal: asks for a reason and a date, then posts the mirror entry. */
export function ReverseDialog({ journal, all, onDone }: { journal: Journal; all: readonly Journal[]; onDone: (reversal: Journal) => void }) {
  const { user, ctx } = useActor();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(localToday());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setReason("");
    setDate(localToday());
    setError("");
  };
  const refused = journal.reversalOf ? "A reversal cannot be reversed." : isReversed(journal, all) ? "This journal is already reversed." : "";

  const confirm = async () => {
    const made = reverseJournal(journal, date, user.id, reason, all, ctx().at);
    if (!made.ok) return setError(made.error);
    setBusy(true);
    try {
      const posted = await postJournals([made.patch.journal], ctx());
      if (!posted.ok) return setError(posted.refusals.map((r) => r.error).join(" "));
      await qc.invalidateQueries({ queryKey: ["money-journals"] });
      const reversal = posted.posted[0];
      if (!reversal) return setError("That reversal was already posted.");
      toast(`${reversal.number} reverses ${journal.number}.`);
      close();
      onDone(reversal);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogTrigger asChild>
        <Button variant="destructive" disabled={refused !== ""} title={refused || undefined}>
          Reverse
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Reverse {journal.number}?</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          A new journal with the sides swapped is posted. The original stays as it is. The date must fall in an open period.
        </DialogDescription>
        <Field label="Reversal date" htmlFor="rev-date">
          <Input id="rev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Your reason" htmlFor="rev-reason">
          <Textarea id="rev-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={close}>
            Keep it
          </Button>
          <Button variant="destructive" loading={busy} disabled={reason.trim() === "" || date === ""} onClick={() => void confirm()}>
            Reverse journal
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

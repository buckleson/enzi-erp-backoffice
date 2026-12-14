"use client";

import type { Period } from "@enzi/domain/finance/calendar";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Field, Textarea, toast } from "@enzi/ui";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { useActor } from "../../buying/requisitions/ctx";
import { closeCheck, closePeriod, reopenPeriod, type CloseCheck } from "./data";

/** Where to go to clear a blocker, from the sentence the domain gave. */
const linkFor = (sentence: string): { href: string; label: string } | undefined => {
  if (/source event/.test(sentence)) return { href: "/money", label: "Money overview" };
  if (/draft journal/.test(sentence)) return { href: "/money/journals", label: "Journals" };
  if (/setting/.test(sentence)) return { href: "/money/books", label: "Books" };
  return undefined;
};

/** Closes a period: lists what still blocks it, and only enables Close when nothing does. */
export function CloseDialog({ period }: { period: Period }) {
  const { ctx } = useActor();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<CloseCheck>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (next: boolean) => {
    setOpen(next);
    setError("");
    setCheck(undefined);
    if (next) void closeCheck(period.id).then(setCheck);
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const r = await closePeriod(period.id, ctx());
      if (!r.ok) return setError(r.error);
      await qc.invalidateQueries();
      toast(`${period.id} is closed.`);
      show(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Close
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Close {period.id}?</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          {period.start} to {period.end}. Nothing can be posted in a closed period.
        </DialogDescription>
        {!check ? (
          <p className="text-sm text-muted-foreground">Checking the period...</p>
        ) : check.blockers.length === 0 ? (
          <p className="text-sm">Nothing stops this period from closing.</p>
        ) : (
          <ul aria-label="Blockers" className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {check.blockers.map((b) => {
              const link = linkFor(b);
              return (
                <li key={b}>
                  {b} {link && <Link className="underline" href={link.href}>{link.label}</Link>}
                  {/posting exception/.test(b) && (
                    <ul className="list-none pl-0">
                      {check.exceptions.map((e) => (
                        <li key={`${e.sourceType}:${e.sourceId}`}>
                          {e.href ? <Link className="underline" href={e.href}>{e.label}</Link> : e.label}: {e.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => show(false)}>
            Keep it open
          </Button>
          <Button loading={busy} disabled={!check || check.blockers.length > 0} onClick={() => void confirm()}>
            Close period
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Reopens a closed period (founder only): needs a reason, which goes in the history. */
export function ReopenDialog({ period }: { period: Period }) {
  const { ctx } = useActor();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (next: boolean) => {
    setOpen(next);
    setReason("");
    setError("");
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const r = await reopenPeriod(period.id, reason, ctx());
      if (!r.ok) return setError(r.error);
      await qc.invalidateQueries();
      toast(`${period.id} is open again.`);
      show(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Reopen
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Reopen {period.id}?</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">The reason is kept in the period history.</DialogDescription>
        <Field label="Your reason" htmlFor="reopen-reason">
          <Textarea id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => show(false)}>
            Keep it closed
          </Button>
          <Button loading={busy} disabled={reason.trim() === ""} onClick={() => void confirm()}>
            Reopen period
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

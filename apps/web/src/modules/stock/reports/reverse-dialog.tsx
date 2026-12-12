"use client";

import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, Field, Textarea } from "@enzi/ui";
import { useRef, useState } from "react";

/** Asks why a movement is reversed. `onConfirm` returns a sentence when the ledger refused. */
export function ReverseDialog({ description, onConfirm, onClose }: { description: string; onConfirm: (reason: string) => Promise<string | undefined>; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const submit = async () => {
    if (busy.current) return;
    const trimmed = reason.trim();
    if (!trimmed) return setError("Say why this movement is reversed.");
    busy.current = true;
    try {
      const refused = await onConfirm(trimmed);
      if (refused) setError(refused);
      else onClose();
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Reverse movement</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>
        <Field label="Reason" htmlFor="reverse-reason" error={error}>
          <Textarea id="reverse-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} />
        </Field>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">Keep it</Button>
          </DialogClose>
          <Button onClick={() => void submit()}>Reverse</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

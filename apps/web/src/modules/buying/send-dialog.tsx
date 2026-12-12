"use client";

import { localToday } from "@enzi/domain/dates";
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, formatDateTime, toast } from "@enzi/ui";
import { useRef, useState } from "react";
import { addressFor, OUTBOX_CHANNELS, sentToday, useOutbox, useSend, type OutboxChannel, type Recipient } from "@/src/data/outbox";

const CHANNEL_LABEL: Record<OutboxChannel, string> = { email: "Email", whatsapp: "WhatsApp" };
const CHANNEL_FIELD: Record<OutboxChannel, string> = { email: "an email address", whatsapp: "a phone number" };

/** A page's full address for a message: this site's origin and base path plus the in-app path. */
export function shareLink(path: string): string {
  if (typeof window === "undefined") return path;
  const { origin, pathname } = window.location;
  const at = pathname.indexOf("/buying");
  // The site is exported with a trailing slash, so the page address has one before the query.
  const withSlash = path.replace(/([^/?])\?/, "$1/?");
  return `${origin}${at > 0 ? pathname.slice(0, at) : ""}${withSlash}`;
}

export interface SendDocument {
  refType: string;
  refId: string;
  subject: string;
  /** The message body, without the link. */
  text: string;
  /** In-app path of the print page. */
  path: string;
}

/**
 * Pick contacts and channels, read the message, and "send" it. Nothing leaves the browser: each choice
 * writes a row to the outbox. A contact and channel already used for this document today are marked and skipped.
 */
export function SendDialog({
  supplierName,
  contacts,
  doc,
  onClose,
}: {
  supplierName: string;
  contacts: Recipient[];
  doc: SendDocument;
  onClose: () => void;
}) {
  const send = useSend();
  const { data: rows = [] } = useOutbox({ refType: doc.refType, refId: doc.refId });
  const today = localToday();
  const link = shareLink(doc.path);
  const body = `${doc.text}\n${link}`;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const key = (i: number, ch: OutboxChannel) => `${i}:${ch}`;
  const toggle = (k: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const busy = useRef(false); // set before any await, so a double click runs this once
  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      let written = 0;
      for (const [i, c] of contacts.entries()) {
        const channels = OUTBOX_CHANNELS.filter((ch) => picked.has(key(i, ch)));
        if (channels.length) written += await send.mutateAsync({ ...doc, to: c, channels, text: doc.text, link });
      }
      toast(written ? `Saved ${written} ${written === 1 ? "message" : "messages"} to the outbox. Nothing was really sent (demo).` : "Already sent today.");
      onClose();
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle className="font-display text-base font-semibold">Send to {supplierName}</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Choose who gets it and how. This is a demo: the message is saved in the outbox and nothing is really sent.
        </DialogDescription>
        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">This supplier has no contact yet. Add one by editing the supplier.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {contacts.map((c, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-md border border-border p-3 text-sm">
                <span className="font-medium">{c.name}</span>
                {OUTBOX_CHANNELS.map((ch) => {
                  const address = addressFor(c, ch);
                  const done = !!address && sentToday(rows, c, ch, today);
                  return (
                    <label key={ch} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!address || done}
                        checked={picked.has(key(i, ch))}
                        onChange={() => toggle(key(i, ch))}
                        aria-label={`${CHANNEL_LABEL[ch]} to ${c.name}`}
                      />
                      <span>
                        {CHANNEL_LABEL[ch]} {address ? `· ${address}` : `· no ${CHANNEL_FIELD[ch].replace(/^an? /, "")}`}
                      </span>
                      {done ? <span className="text-xs text-muted-foreground">Already sent today</span> : null}
                    </label>
                  );
                })}
              </li>
            ))}
          </ul>
        )}
        <div className="rounded-md bg-muted p-3 text-sm">
          <p className="font-medium">{doc.subject}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{body}</p>
        </div>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
          <Button disabled={picked.size === 0 || send.isPending} onClick={() => void confirm()}>
            Send (demo)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "Sent (demo)" with the outbox rows for one document, or nothing when none were sent. */
export function SentLog({ refType, refId }: { refType: string; refId: string }) {
  const { data: rows = [] } = useOutbox({ refType, refId });
  if (rows.length === 0) return null;
  return (
    <section aria-label="Sent (demo)" className="flex flex-col gap-1 text-sm">
      <h3 className="font-medium">Sent (demo)</h3>
      <ul className="flex flex-col gap-0.5 text-muted-foreground">
        {rows.map((r) => (
          <li key={r.id}>
            {formatDateTime(r.at)} · {r.to.name} · {CHANNEL_LABEL[r.channel]} · {addressFor(r.to, r.channel)}
          </li>
        ))}
      </ul>
    </section>
  );
}

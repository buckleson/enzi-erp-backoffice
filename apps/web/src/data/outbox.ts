"use client";

import { localToday } from "@enzi/domain/dates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createLocalRepository } from "./local-store";

export const OUTBOX_CHANNELS = ["email", "whatsapp"] as const;
export type OutboxChannel = (typeof OUTBOX_CHANNELS)[number];
export const OUTBOX_STATUS = "demo – not sent";

const OutboxSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  at: z.string(),
  to: z.object({ name: z.string(), email: z.string().optional(), phone: z.string().optional() }),
  channel: z.enum(OUTBOX_CHANNELS),
  subject: z.string(),
  text: z.string(),
  link: z.string(),
  refType: z.string().min(1),
  refId: z.string().min(1),
  status: z.literal(OUTBOX_STATUS),
});
export type OutboxRow = z.infer<typeof OutboxSchema>;

/** Nothing leaves the browser: sending writes a row here, and that is all (ADR-039). */
export const outboxRepo = createLocalRepository<OutboxRow>({ name: "outbox", schema: OutboxSchema, seed: [], version: 1 });

export type Recipient = { name: string; email?: string; phone?: string };
export const addressFor = (to: Recipient, channel: OutboxChannel) => (channel === "email" ? to.email : to.phone);
const sameDay = (row: OutboxRow, today: string) => localToday(new Date(row.at)) === today;
const sameTarget = (row: OutboxRow, to: Recipient, channel: OutboxChannel) =>
  row.channel === channel && row.to.name === to.name && addressFor(row.to, channel) === addressFor(to, channel);

export function useOutbox(filter?: { refType: string; refId: string }) {
  return useQuery({
    queryKey: ["outbox", "list", filter?.refType, filter?.refId],
    queryFn: async () => (await outboxRepo.list({ filters: filter, pageSize: 10_000 })).items.sort((a, b) => b.at.localeCompare(a.at)),
  });
}

export interface SendInput {
  refType: string;
  refId: string;
  to: Recipient;
  channels: OutboxChannel[];
  subject: string;
  text: string;
  link: string;
}

let queue: Promise<unknown> = Promise.resolve();
/** One send at a time, so the "already sent today" check and the write cannot interleave with another send. */
const inLine = <T,>(run: () => Promise<T>): Promise<T> => {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
};

async function write(input: SendInput): Promise<number> {
  const now = new Date();
  const today = localToday(now);
  const existing = (await outboxRepo.list({ filters: { refType: input.refType, refId: input.refId }, pageSize: 10_000 })).items;
  let written = 0;
  for (const channel of input.channels) {
    if (!addressFor(input.to, channel)) continue;
    if (existing.some((r) => sameDay(r, today) && sameTarget(r, input.to, channel))) continue;
    await outboxRepo.create({
      at: now.toISOString(),
      to: input.to,
      channel,
      subject: input.subject,
      text: input.text,
      link: input.link,
      refType: input.refType,
      refId: input.refId,
      status: OUTBOX_STATUS,
    });
    written += 1;
  }
  return written;
}

/** Writes one row per channel, except where the same document already went to the same contact on the same channel today. Returns how many were new. */
export function useSend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendInput) => inLine(() => write(input)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outbox"] }),
  });
}

/** Whether this document already went to this contact on this channel today. */
export function sentToday(rows: readonly OutboxRow[], to: Recipient, channel: OutboxChannel, today: string) {
  return rows.some((r) => sameDay(r, today) && sameTarget(r, to, channel));
}

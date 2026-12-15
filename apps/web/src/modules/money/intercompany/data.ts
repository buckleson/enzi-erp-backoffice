import { useQuery } from "@tanstack/react-query";

import { isRealDate, localToday } from "@enzi/domain/dates";
import { confirmSetting } from "@enzi/domain/finance/books";
import { sourceKey, type Journal } from "@enzi/domain/finance/journal";
import { convertUnits, rateOn } from "@enzi/domain/finance/money";
import { dayOf } from "@enzi/domain/finance/post-stock";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { serial } from "../../making/tech-packs/data";
import { bookRepo } from "../data";
import { loadPostingData, pendingPostings, POSTING_KEY } from "../posting";

export type Transfer = {
  refId: string;
  skuId: string;
  name: string;
  date: string;
  qty: number;
  /** Minor units: SG cost and transfer price (SGD); undefined when no cost could be worked out yet. */
  cost?: number;
  price?: number;
  sgJournal?: string;
  inJournal?: string;
};
export type Balance = { companyId: string; account: string; counterpart: string; currency: string; amount: number };
export type Intercompany = {
  transfers: Transfer[];
  balances: Balance[];
  /** IN payable minus SG receivable at today's rate, in INR; undefined when there is no rate. */
  difference?: number;
  placeholder: boolean;
  markup?: number;
};

const sumLines = (j: { lines: readonly { account: string; debit: number; credit: number }[] }, code: string, side: "debit" | "credit") =>
  j.lines.filter((l) => l.account === code).reduce((n, l) => n + l[side], 0);

/** Owner changes co-sg to co-in with the journals they posted, and the IC balances from posted journals. */
export async function loadIntercompany(): Promise<Intercompany> {
  const data = await loadPostingData();
  const pending = pendingPostings(data);
  const sg = data.books.find((b) => b.companyId === "co-sg");
  const inn = data.books.find((b) => b.companyId === "co-in");
  const markup = sg?.settings.find((s) => s.key === "transferMarkupPct");
  const byKey = (key: string): Journal | undefined => data.journals.find((j) => j.source !== "manual" && j.source.key === key);
  const draftByKey = (key: string) => pending.drafts.find((d) => d.source.key === key);

  const ins = data.movements.filter((m) => m.kind === "owner-change" && m.ownerId === "co-in" && m.qty > 0 && m.refId);
  const used = new Set<string>();
  const transfers: Transfer[] = [];
  for (const out of data.movements.filter((m) => m.kind === "owner-change" && m.ownerId === "co-sg" && m.qty < 0 && m.refId)) {
    const into = ins.find((i) => !used.has(i.id) && i.refId === out.refId && i.skuId === out.skuId && i.at === out.at && i.qty === -out.qty);
    if (!into) continue;
    used.add(into.id);
    const refId = out.refId!;
    const sgKey = sourceKey("customs-transfer", refId, out.skuId);
    const inKey = sourceKey("customs-transfer-in", refId, out.skuId);
    const sgJ = byKey(sgKey);
    const src = sgJ ?? draftByKey(sgKey);
    transfers.push({
      refId,
      skuId: out.skuId,
      name: data.materials.find((m) => m.id === out.skuId)?.name ?? out.skuId,
      date: dayOf(out.at),
      qty: into.qty,
      cost: src ? sumLines(src, "5010", "debit") : undefined,
      price: src ? sumLines(src, "1250", "debit") : undefined,
      sgJournal: sgJ?.number,
      inJournal: byKey(inKey)?.number,
    });
  }
  transfers.sort((a, b) => b.date.localeCompare(a.date));

  const net = (companyId: string, code: string, side: "debit" | "credit") =>
    data.journals.filter((j) => j.companyId === companyId).reduce((n, j) => n + sumLines(j, code, side) - sumLines(j, code, side === "debit" ? "credit" : "debit"), 0);
  const balances: Balance[] = [
    { companyId: "co-sg", account: "1250", counterpart: "co-in", currency: sg?.currency ?? "SGD", amount: net("co-sg", "1250", "debit") },
    { companyId: "co-in", account: "2500", counterpart: "co-sg", currency: inn?.currency ?? "INR", amount: net("co-in", "2500", "credit") },
  ];
  const rate = rateOn(data.rates, balances[0]!.currency, balances[1]!.currency, localToday());
  return {
    transfers,
    balances,
    difference: rate === undefined ? undefined : balances[1]!.amount - convertUnits(balances[0]!.amount, rate),
    placeholder: markup?.status === "placeholder",
    markup: typeof markup?.value === "number" ? markup.value : undefined,
  };
}

export const useIntercompany = () => useQuery({ queryKey: [POSTING_KEY, "intercompany"], queryFn: loadIntercompany });

export type ConfirmResult = { ok: true } | { ok: false; error: string };

/** Records the adviser's markup on both books. Runs in the serial queue; all or nothing. Journals already posted keep their flag. */
export function confirmMarkup(value: number, note: string, on: string, ctx: Ctx): Promise<ConfirmResult> {
  return serial(async () => {
    if (isRealDate(on) && on > localToday()) return { ok: false, error: "The confirmation date cannot be in the future." };
    const books = (await bookRepo.list({ pageSize: 100 })).items.filter((b) => b.companyId === "co-sg" || b.companyId === "co-in");
    if (books.length !== 2) return { ok: false, error: "Both the Singapore and the India book are needed." };
    const patches = [];
    for (const book of books) {
      const r = confirmSetting(book, "transferMarkupPct", value, ctx.user, note, on);
      if (!r.ok) return r;
      patches.push([book.id, r.patch] as const);
    }
    for (const [id, patch] of patches) await bookRepo.update(id, patch);
    return { ok: true };
  });
}

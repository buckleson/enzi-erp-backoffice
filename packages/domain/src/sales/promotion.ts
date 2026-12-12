import { z } from "zod";
import { isRealDate } from "../dates";

export const PROMOTION_KINDS = [
  "code",
  "buy-x-get-y",
  "price-drop",
  "member",
] as const;

const day = z.string().refine(isRealDate, "Use a real date as YYYY-MM-DD");

export const PromotionSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    kind: z.enum(PROMOTION_KINDS),
    pct: z.number().min(1).max(100),
    code: z.string().optional(),
    buyQty: z.number().int().min(1).optional(),
    getQty: z.number().int().min(1).optional(),
    /** Empty = every style. */
    styleCodes: z.array(z.string()),
    startsOn: day,
    endsOn: day,
    /** Member kind only: the offer is for the member's birthday month. */
    birthday: z.boolean().optional(),
  })
  .superRefine((p, ctx) => {
    const bad = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (p.kind === "code" && !p.code?.trim())
      bad("code", "A code offer needs a code");
    if (p.kind === "buy-x-get-y") {
      if (p.buyQty === undefined) bad("buyQty", "Buy quantity is needed");
      if (p.getQty === undefined) bad("getQty", "Get quantity is needed");
    }
    if (p.birthday && p.kind !== "member")
      bad("birthday", "Only member offers can be for birthdays");
    if (p.endsOn < p.startsOn)
      bad("endsOn", "End date must not be before the start date");
  });
export type Promotion = z.infer<typeof PromotionSchema>;

export type PromoLine = {
  skuId: string;
  styleCode: string;
  qty: number;
  listPrice: number;
};
export type PricedLine = {
  skuId: string;
  qty: number;
  listPrice: number;
  unitPrice: number;
  promotionId?: string;
};
export type PromoCtx = {
  today: string;
  member?: boolean;
  birthday?: string;
  code?: string;
};

const paise = (rupees: number) => Math.round(rupees * 100);

/** Prices the lines with the best live promotion each (lowest unit price; one promotion per line). */
export function applyPromotions(
  lines: readonly PromoLine[],
  promos: readonly Promotion[],
  ctx: PromoCtx,
): { lines: PricedLine[]; discount: number } {
  const code = ctx.code?.trim().toLowerCase();
  const live = promos.filter((p) => {
    if (ctx.today < p.startsOn || ctx.today > p.endsOn) return false;
    if (p.kind === "code")
      return (
        code !== undefined &&
        code !== "" &&
        p.code?.trim().toLowerCase() === code
      );
    if (p.kind === "member") {
      if (!ctx.member) return false;
      if (p.birthday)
        return (
          ctx.birthday !== undefined &&
          ctx.birthday.slice(0, 2) === ctx.today.slice(5, 7)
        );
    }
    return true;
  });

  // best[i] = lowest unit price in paise so far and who gave it
  const best = lines.map((l) => ({
    unit: paise(l.listPrice),
    id: undefined as string | undefined,
  }));
  const matches = (p: Promotion, l: PromoLine) =>
    p.styleCodes.length === 0 || p.styleCodes.includes(l.styleCode);
  const offer = (i: number, unit: number, id: string) => {
    if (unit < best[i]!.unit) best[i] = { unit, id };
  };

  for (const p of live) {
    if (p.kind !== "buy-x-get-y") {
      lines.forEach((l, i) => {
        if (matches(p, l))
          offer(
            i,
            Math.round((paise(l.listPrice) * (100 - p.pct)) / 100),
            p.id,
          );
      });
      continue;
    }
    const idx = lines
      .map((l, i) => i)
      .filter((i) => lines[i]!.qty > 0 && matches(p, lines[i]!));
    const group = p.buyQty! + p.getQty!;
    const total = idx.reduce((n, i) => n + lines[i]!.qty, 0);
    const free = Math.floor(total / group) * p.getQty!;
    if (free === 0) continue;
    // the cheapest pieces are free (ties: earlier line first)
    let left0 = free;
    let worth = 0;
    for (const i of [...idx].sort((x, y) => paise(lines[x]!.listPrice) - paise(lines[y]!.listPrice) || x - y)) {
      const take = Math.min(left0, lines[i]!.qty);
      worth += take * Math.round((paise(lines[i]!.listPrice) * p.pct) / 100);
      left0 -= take;
      if (left0 === 0) break;
    }
    // spread over the group's lines in proportion to price; the last line takes the rounding
    const totals = idx.map((i) => paise(lines[i]!.listPrice) * lines[i]!.qty);
    const sum = totals.reduce((a, b) => a + b, 0);
    let left = worth;
    idx.forEach((i, k) => {
      const share =
        k === idx.length - 1 ? left : Math.floor((worth * totals[k]!) / sum);
      left -= share;
      const qty = lines[i]!.qty;
      offer(i, Math.round((totals[k]! - share) / qty), p.id);
    });
  }

  let off = 0;
  const out = lines.map((l, i): PricedLine => {
    const b = best[i]!;
    off += (paise(l.listPrice) - b.unit) * l.qty;
    const priced: PricedLine = {
      skuId: l.skuId,
      qty: l.qty,
      listPrice: l.listPrice,
      unitPrice: b.unit / 100,
    };
    if (b.id !== undefined) priced.promotionId = b.id;
    return priced;
  });
  return { lines: out, discount: off / 100 };
}

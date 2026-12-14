import type { Book } from "./books";
import { buildDraft, dayOf, type StockPosting } from "./post-stock";
import { convertUnits, rateOn, type RateRow } from "./money";
import { cogs, type CostEvent } from "./valuation";
import type { Movement } from "../stock/ledger";

/** The two owner-change rows the ledger writes (out of the seller, into the buyer), sharing one refId. */
export type OwnerChangePair = readonly [
  Pick<Movement, "at" | "skuId" | "qty" | "ownerId" | "kind" | "refId">,
  Pick<Movement, "at" | "skuId" | "qty" | "ownerId" | "kind" | "refId">,
];

/** Cost per the SG book's markup: avg × (1 + markup/100), rounded half up. */
export function transferPrice(avgCostMinor: number, book: Book): number {
  const s = book.settings.find((x) => x.key === "transferMarkupPct");
  if (!s || typeof s.value !== "number") throw new Error("The transfer markup is not set in this book.");
  return convertUnits(avgCostMinor, Number((1 + s.value / 100).toFixed(12)));
}

/** Customs title transfer co-sg → co-in: SG sells at the transfer price (SGD), IN buys it at the date's SGD→INR rate. */
export function postCustomsTransfer(pair: OwnerChangePair, costEvents: readonly CostEvent[], books: readonly Book[], rates: readonly RateRow[]): StockPosting {
  const [out, into] = pair;
  const refId = out.refId ?? "";
  if (out.kind !== "owner-change" || into.kind !== "owner-change" || !refId || out.skuId !== into.skuId || out.refId !== into.refId || out.qty >= 0 || into.qty !== -out.qty)
    return { refusal: "An owner change is one row out and one row in of the same item and quantity." };
  if (out.ownerId !== "co-sg" || into.ownerId !== "co-in") return { refusal: `Only a co-sg to co-in owner change posts; this one is ${out.ownerId} to ${into.ownerId}.` };
  const sg = books.find((b) => b.companyId === "co-sg");
  const inn = books.find((b) => b.companyId === "co-in");
  if (!sg || !inn) return { refusal: "Both the SG and the IN book are needed." };
  const setting = sg.settings.find((x) => x.key === "transferMarkupPct");
  if (!setting || typeof setting.value !== "number") return { refusal: "The SG book has no transfer markup." };
  const date = dayOf(out.at);
  const c = cogs(costEvents, out.skuId, into.qty, "co-sg", date);
  if (!c.ok) return { refusal: `Customs transfer ${refId}: ${c.error}` };
  const rate = rateOn(rates, sg.currency, inn.currency, date);
  if (rate === undefined) return { refusal: `Customs transfer ${refId}: no ${sg.currency} to ${inn.currency} rate on ${date}.` };
  try {
    const cost = c.patch.valueMinor;
    const price = transferPrice(cost, sg);
    const placeholder = setting.status === "placeholder";
    const memo = `Customs transfer ${refId}`;
    const a = buildDraft("co-sg", date, { type: "customs-transfer", id: refId, step: out.skuId }, memo, [["1250", price], ["5010", cost]], [["4100", price], ["1320", cost]], placeholder);
    if (typeof a === "string") return { refusal: a };
    const inr = convertUnits(price, rate);
    const b = buildDraft("co-in", date, { type: "customs-transfer-in", id: refId, step: out.skuId }, memo, [["1300", inr]], [["2500", inr]], placeholder);
    if (typeof b === "string") return { refusal: b };
    return { drafts: [a, b] };
  } catch (e) {
    return { refusal: `Customs transfer ${refId}: ${(e as Error).message}` };
  }
}

import { describe, expect, it } from "vitest";

import type { Style } from "../product/style";
import { ownerChange } from "../stock/ledger";
import type { Book } from "./books";
import { postCustomsTransfer, transferPrice, type OwnerChangePair } from "./intercompany";
import { validateJournal, type NewJournal } from "./journal";
import { convertUnits, type RateRow } from "./money";
import { postCapitalisation, postCogs, type StockMovement, type StockPosting } from "./post-stock";
import type { CostEvent } from "./valuation";

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
};

const book = (companyId: string, currency: string, markup: number | boolean | null = 10, status: "placeholder" | "confirmed" = "placeholder"): Book => ({
  companyId,
  currency,
  fiscalStartMonth: 4,
  status: "active",
  settings: markup === null ? [] : [{ key: "transferMarkupPct", value: markup, status }],
});
const sg = book("co-sg", "SGD");
const inn = book("co-in", "INR", null);
const books = (markup: number | boolean | null = 10, status: "placeholder" | "confirmed" = "placeholder") => [book("co-sg", "SGD", markup, status), inn];

const rcpt = (companyId: string, skuId: string, date: string, qty: number, valueMinor: number, seq = 1): CostEvent => ({ kind: "receipt", companyId, skuId, date, seq, qty, valueMinor });
const mv = (o: Partial<StockMovement>): StockMovement => ({ at: "2026-02-01T10:00:00+05:30", skuId: "sku-a", qty: -2, ownerId: "co-in", kind: "sale", refType: "pos-sale", refId: "S1", ...o });
const ret = (o: Partial<StockMovement>): StockMovement => mv({ kind: "sale-return", refType: "customer-return", qty: 1, refId: "R1", ...o });
const con = (o: Partial<StockMovement>): StockMovement => mv({ kind: "consumption", refType: "production-order", skuId: "mat-a", qty: -3, refId: "PO1", ...o });

const drafts = (r: StockPosting): NewJournal[] => {
  if ("refusal" in r) throw new Error(r.refusal);
  return r.drafts;
};
const refusal = (r: StockPosting): string => {
  if (!("refusal" in r)) throw new Error(`expected a refusal, got ${JSON.stringify(r.drafts)}`);
  return r.refusal;
};
const bookFor = (d: NewJournal): Book => (d.companyId === "co-sg" ? sg : inn);
const allValid = (ds: readonly NewJournal[]) => {
  for (const d of ds) {
    expect(validateJournal(d, bookFor(d))).toBeUndefined();
    const dr = d.lines.reduce((s, l) => s + l.debit, 0);
    const cr = d.lines.reduce((s, l) => s + l.credit, 0);
    expect(dr).toBe(cr);
  }
  const keys = ds.map((d) => keyOf(d));
  expect(new Set(keys).size).toBe(keys.length);
};
const keyOf = (d: NewJournal): string => (typeof d.source === "string" ? d.source : d.source.key);
const amountOf = (d: NewJournal, account: string, side: "debit" | "credit") => d.lines.find((l) => l.account === account && l[side] > 0)?.[side];

const tee = { id: "PACE-TEE", createdAt: "", updatedAt: "", code: "PACE-TEE", name: "Pace Tee", category: "tops", gender: "unisex", season: "ss", colours: [{ code: "EMBER", name: "Ember", hex: "#f00" }], sizes: ["S", "XL"], mrp: 999, cost: 250, hsn: "6109", status: "active" } as unknown as Style;
const gXL = "sku-pace-tee-ember-xl";

// Two receipts: avg 100 on Jan 1, avg 200 from Jan 10 (20 units worth 4000).
const twoDays = [rcpt("co-in", "sku-a", "2026-01-01", 10, 1000), rcpt("co-in", "sku-a", "2026-01-10", 10, 3000)];

describe("postCogs edges (AC1)", () => {
  it("empty input posts nothing", () => {
    expect(postCogs([], [])).toEqual({ drafts: [] });
  });

  it("sales-order sales post like pos-sale; date is the local date; source key cogs:<refId>:<ownerId>", () => {
    const [d, ...rest] = drafts(postCogs([mv({ refType: "sales-order", refId: "SO9" })], twoDays));
    expect(rest).toHaveLength(0);
    expect(d!.lines).toEqual([{ account: "5000", debit: 400, credit: 0 }, { account: "1300", debit: 0, credit: 400 }]);
    expect(d!.date).toBe("2026-02-01");
    expect(d!.companyId).toBe("co-in");
    expect(d!.source).toMatchObject({ type: "cogs", id: "SO9" });
    expect(keyOf(d!)).toBe("cogs:SO9:co-in");
  });

  it("ignores sales with other refTypes, returns without customer-return, and other kinds", () => {
    const rows = [
      mv({ refType: undefined }),
      mv({ refType: "transfer" }),
      mv({ refType: "customer-return" }),
      mv({ kind: "sale-return", refType: "pos-sale", qty: 1 }),
      mv({ kind: "sale-return", refType: undefined, qty: 1 }),
      mv({ kind: "consumption", refType: "pos-sale" }),
      mv({ kind: "owner-change", refType: "pos-sale" }),
    ];
    expect(postCogs(rows, [])).toEqual({ drafts: [] });
  });

  it("a referenced sale with no refId is refused, not silently dropped", () => {
    const r = postCogs([mv({ refId: undefined as unknown as string })], twoDays);
    expect(refusal(r)).toMatch(/reference/);
  });

  it("several SKUs in one sale give one draft at the summed cost", () => {
    const costs = [rcpt("co-in", "sku-a", "2026-01-01", 10, 1000), rcpt("co-in", "sku-b", "2026-01-01", 4, 1000)];
    const ds = drafts(postCogs([mv({ skuId: "sku-a", qty: -2 }), mv({ skuId: "sku-b", qty: -1 })], costs));
    expect(ds).toHaveLength(1);
    expect(amountOf(ds[0]!, "5000", "debit")).toBe(450);
    allValid(ds);
  });

  it("mixed sale and return under one refId give two drafts with distinct source keys", () => {
    const ds = drafts(postCogs([mv({ refId: "S1" }), ret({ refId: "S1", qty: 1 })], twoDays));
    expect(ds.map((d) => keyOf(d))).toEqual(["cogs:S1:co-in", "cogs-return:S1:co-in"]);
    expect(ds[0]!.lines.map((l) => l.account)).toEqual(["5000", "1300"]);
    expect(ds[1]!.lines).toEqual([{ account: "1300", debit: 200, credit: 0 }, { account: "5000", debit: 0, credit: 200 }]);
    allValid(ds);
  });

  it("same refId under two owners posts one draft per owner with globally distinct keys", () => {
    const costs = [...twoDays, rcpt("co-sg", "sku-a", "2026-01-01", 10, 500)];
    const ds = drafts(postCogs([mv({ ownerId: "co-in" }), mv({ ownerId: "co-sg" })], costs));
    expect(ds.map((d) => [d.companyId, amountOf(d, "1300", "credit")])).toEqual([["co-in", 400], ["co-sg", 100]]);
    expect(ds.map((d) => keyOf(d))).toEqual(["cogs:S1:co-in", "cogs:S1:co-sg"]);
    allValid(ds);
  });

  it("rows on different days in one group: each costed at its own date's average, journal dated the latest", () => {
    const rows = [mv({ at: "2026-01-12T10:00:00+05:30", qty: -1 }), mv({ at: "2026-01-05T10:00:00+05:30", qty: -1 })];
    const [d] = drafts(postCogs(rows, twoDays));
    expect(amountOf(d!, "5000", "debit")).toBe(100 + 200);
    expect(d!.date).toBe("2026-01-12");
    expect(d!.at).toBe("2026-01-12");
  });

  it("a plain YYYY-MM-DD movement date passes through", () => {
    const [d] = drafts(postCogs([mv({ at: "2026-01-05", qty: -1 })], twoDays));
    expect(d!.date).toBe("2026-01-05");
    expect(amountOf(d!, "5000", "debit")).toBe(100);
  });

  it("returns are costed at the average on the return date, not the original sale's", () => {
    const [d] = drafts(postCogs([ret({ at: "2026-01-12T09:00:00+05:30", qty: 2 })], twoDays));
    expect(amountOf(d!, "1300", "debit")).toBe(400);
    expect(d!.source).toMatchObject({ type: "cogs-return", id: "R1" });
    expect(keyOf(d!)).toBe("cogs-return:R1:co-in");
  });

  it("selling more than the costed stock is costed at the average, never refused", () => {
    const [d] = drafts(postCogs([mv({ qty: -5 })], [rcpt("co-in", "sku-a", "2026-01-01", 2, 200)]));
    expect(amountOf(d!, "5000", "debit")).toBe(500);
  });

  it("a never-costed garment falls back to its style's standard cost", () => {
    const [d] = drafts(postCogs([mv({ skuId: gXL, qty: -2 })], [], [tee]));
    expect(amountOf(d!, "5000", "debit")).toBe(50000);
    allValid([d!]);
  });

  it("no cost and no style refuses naming the sku and the memo", () => {
    const r = refusal(postCogs([mv({ skuId: gXL, refId: "S7" })], []));
    expect(r).toContain(gXL);
    expect(r).toContain("S7");
  });

  it("a cost from another company does not count", () => {
    expect(refusal(postCogs([mv({})], [rcpt("co-sg", "sku-a", "2026-01-01", 10, 1000)]))).toContain("sku-a");
  });

  it("one bad group refuses the whole call (no partial drafts)", () => {
    const r = postCogs([mv({ refId: "S1" }), mv({ refId: "S2", skuId: "sku-none" })], twoDays);
    expect(refusal(r)).toContain("sku-none");
  });

  it("a return that cannot be costed refuses even when the sales post", () => {
    expect(refusal(postCogs([mv({}), ret({ skuId: "sku-none" })], twoDays))).toContain("sku-none");
  });

  it.runIf(new Date("2026-02-01T12:00:00Z").getTimezoneOffset() === -330)("IST day boundary: 23:59 is the same day, 00:01 is the next", () => {
    const costs = [rcpt("co-in", "sku-a", "2026-02-02", 10, 1000)];
    expect(refusal(postCogs([mv({ at: "2026-02-01T23:59:00+05:30" })], costs))).toContain("2026-02-01");
    const [d] = drafts(postCogs([mv({ at: "2026-02-02T00:01:00+05:30" })], costs));
    expect(d!.date).toBe("2026-02-02");
    const [u] = drafts(postCogs([mv({ at: "2026-02-01T18:31:00Z" })], costs));
    expect(u!.date).toBe("2026-02-02");
  });

  it("does not mutate frozen inputs and is repeatable", () => {
    const rows = deepFreeze([mv({}), ret({})]);
    const costs = deepFreeze([...twoDays]);
    const styles = deepFreeze([tee]);
    const a = postCogs(rows, costs, styles);
    expect(postCogs(rows, costs, styles)).toEqual(a);
    allValid(drafts(a));
  });
});

describe("postCapitalisation edges (AC2)", () => {
  const costs = [rcpt("co-in", "mat-a", "2026-01-01", 10, 5000), rcpt("co-in", "mat-b", "2026-01-01", 4, 1000), rcpt("co-sg", "mat-a", "2026-01-01", 10, 2000)];

  it("empty input and non-consumption rows post nothing", () => {
    expect(postCapitalisation([], [])).toEqual({ drafts: [] });
    expect(postCapitalisation([mv({}), con({ kind: "sale" })], [])).toEqual({ drafts: [] });
  });

  it("two materials in one production order give one draft at the summed average cost", () => {
    const ds = drafts(postCapitalisation([con({ skuId: "mat-a", qty: -3 }), con({ skuId: "mat-b", qty: -2 })], costs));
    expect(ds).toHaveLength(1);
    expect(ds[0]!.lines).toEqual([{ account: "1300", debit: 2000, credit: 0 }, { account: "1310", debit: 0, credit: 2000 }]);
    expect(keyOf(ds[0]!)).toBe("capitalisation:PO1:co-in");
    allValid(ds);
  });

  it("co-sg capitalises to 1320 under its own key", () => {
    const [d] = drafts(postCapitalisation([con({ ownerId: "co-sg" })], costs));
    expect(d!.companyId).toBe("co-sg");
    expect(d!.lines).toEqual([{ account: "1320", debit: 600, credit: 0 }, { account: "1310", debit: 0, credit: 600 }]);
    expect(keyOf(d!)).toBe("capitalisation:PO1:co-sg");
  });

  it("one material with no average refuses naming it, even when the other is costed", () => {
    const r = refusal(postCapitalisation([con({ skuId: "mat-a" }), con({ skuId: "mat-z" })], costs));
    expect(r).toContain("mat-z");
  });

  it("a material with only pending landed value (no receipt) has no average and is refused", () => {
    const landed: CostEvent = { kind: "landed", companyId: "co-in", skuId: "mat-c", date: "2026-01-01", seq: 1, valueMinor: 900 };
    expect(refusal(postCapitalisation([con({ skuId: "mat-c" })], [landed]))).toContain("mat-c");
  });

  it("other owners are refused naming the owner", () => {
    expect(refusal(postCapitalisation([con({ ownerId: "co-x" })], costs))).toContain("co-x");
  });

  it("consumption costed on the movement's date, not later receipts", () => {
    const later = [rcpt("co-in", "mat-a", "2026-03-01", 10, 5000)];
    expect(refusal(postCapitalisation([con({})], later))).toContain("mat-a");
  });

  it("does not mutate frozen inputs", () => {
    const rows = deepFreeze([con({}), con({ skuId: "mat-b", qty: -1 })]);
    const a = postCapitalisation(rows, deepFreeze([...costs]));
    allValid(drafts(a));
  });
});

describe("transferPrice (AC3)", () => {
  it("markup 0 keeps the cost; 100 doubles it", () => {
    expect(transferPrice(400, book("co-sg", "SGD", 0))).toBe(400);
    expect(transferPrice(400, book("co-sg", "SGD", 100))).toBe(800);
  });

  it("rounds half up at exactly .5 of a minor unit", () => {
    expect(transferPrice(5, sg)).toBe(6); // 5.5
    expect(transferPrice(15, sg)).toBe(17); // 16.5
    expect(transferPrice(4, book("co-sg", "SGD", 12.5))).toBe(5); // 4.5
    expect(transferPrice(3, sg)).toBe(3); // 3.3
    expect(transferPrice(7, sg)).toBe(8); // 7.7
  });

  it("is exact for float-awkward markups", () => {
    expect(transferPrice(1000, book("co-sg", "SGD", 7))).toBe(1070);
    expect(transferPrice(100000, book("co-sg", "SGD", 0.1))).toBe(100100);
  });

  it("throws a sentence when the markup is missing or not a number", () => {
    expect(() => transferPrice(100, book("co-sg", "SGD", null))).toThrow(/markup/);
    expect(() => transferPrice(100, book("co-sg", "SGD", true))).toThrow(/markup/);
  });
});

describe("postCustomsTransfer (AC3-5)", () => {
  const costs = [rcpt("co-sg", "sku-a", "2026-01-01", 10, 1000)];
  const rates: RateRow[] = [{ from: "SGD", to: "INR", date: "2026-01-01", rate: 62.5 }];
  const legs = (o: { from?: string; to?: string; qty?: number; skuId?: string; refId?: string; at?: string } = {}): OwnerChangePair =>
    ownerChange({ skuId: o.skuId ?? "sku-a", locationId: "loc-w", at: o.at ?? "2026-02-01T10:00:00+05:30", by: "t", refId: o.refId ?? "OC1", state: "on-the-way", fromOwner: o.from ?? "co-sg", toOwner: o.to ?? "co-in", qty: o.qty ?? 4 });

  it("posts the SG and IN drafts from a real ownerChange pair", () => {
    const ds = drafts(postCustomsTransfer(legs(), costs, books(), rates));
    expect(ds).toHaveLength(2);
    const [a, b] = ds;
    expect(a!.companyId).toBe("co-sg");
    expect(a!.lines).toEqual([
      { account: "1250", debit: 440, credit: 0 },
      { account: "5010", debit: 400, credit: 0 },
      { account: "4100", debit: 0, credit: 440 },
      { account: "1320", debit: 0, credit: 400 },
    ]);
    expect(b!.companyId).toBe("co-in");
    expect(b!.lines).toEqual([{ account: "1300", debit: 27500, credit: 0 }, { account: "2500", debit: 0, credit: 27500 }]);
    expect(a!.date).toBe("2026-02-01");
    expect(b!.date).toBe("2026-02-01");
    expect(keyOf(a!)).not.toBe(keyOf(b!));
    allValid(ds);
  });

  it("IN amount is the rounded SG price converted, not the unrounded price", () => {
    // cost 5, markup 10 -> 5.5 -> price 6; 6 x 62.5 = 375 (5.5 x 62.5 would give 344)
    const ds = drafts(postCustomsTransfer(legs({ qty: 1 }), [rcpt("co-sg", "sku-a", "2026-01-01", 1, 5)], books(), rates));
    expect(amountOf(ds[0]!, "1250", "debit")).toBe(6);
    expect(amountOf(ds[1]!, "1300", "debit")).toBe(375);
    allValid(ds);
  });

  it("price x rate rounds half up", () => {
    // markup 0: price = cost = 441; 441 x 62.5 = 27562.5 -> 27563
    const ds = drafts(postCustomsTransfer(legs({ qty: 1 }), [rcpt("co-sg", "sku-a", "2026-01-01", 1, 441)], books(0), rates));
    expect(amountOf(ds[1]!, "1300", "debit")).toBe(27563);
    // 441 x 62.37 = 27505.17 -> 27505
    const ds2 = drafts(postCustomsTransfer(legs({ qty: 1 }), [rcpt("co-sg", "sku-a", "2026-01-01", 1, 441)], books(0), [{ from: "SGD", to: "INR", date: "2026-01-01", rate: 62.37 }]));
    expect(amountOf(ds2[1]!, "2500", "credit")).toBe(27505);
  });

  it("markup 0 still balances (price = cost on both SG legs); markup 100 doubles the price", () => {
    const zero = drafts(postCustomsTransfer(legs(), costs, books(0), rates));
    expect(amountOf(zero[0]!, "1250", "debit")).toBe(400);
    expect(amountOf(zero[0]!, "5010", "debit")).toBe(400);
    allValid(zero);
    const hundred = drafts(postCustomsTransfer(legs(), costs, books(100), rates));
    expect(amountOf(hundred[0]!, "4100", "credit")).toBe(800);
    expect(amountOf(hundred[1]!, "1300", "debit")).toBe(50000);
    allValid(hundred);
  });

  it("uses the inverse INR->SGD rate when no direct rate exists", () => {
    const inv: RateRow[] = [{ from: "INR", to: "SGD", date: "2026-01-01", rate: 0.016 }];
    const ds = drafts(postCustomsTransfer(legs(), costs, books(), inv));
    expect(amountOf(ds[1]!, "1300", "debit")).toBe(convertUnits(440, 1 / 0.016));
    expect(amountOf(ds[1]!, "1300", "debit")).toBe(27500);
  });

  it("uses the latest rate on or before the transfer date; a later rate alone is refused", () => {
    const rs: RateRow[] = [
      { from: "SGD", to: "INR", date: "2026-01-01", rate: 60 },
      { from: "SGD", to: "INR", date: "2026-02-01", rate: 62.5 },
      { from: "SGD", to: "INR", date: "2026-02-02", rate: 70 },
    ];
    expect(amountOf(drafts(postCustomsTransfer(legs(), costs, books(), rs))[1]!, "1300", "debit")).toBe(27500);
    const r = refusal(postCustomsTransfer(legs(), costs, books(), [{ from: "SGD", to: "INR", date: "2026-02-02", rate: 62.5 }]));
    expect(r).toMatch(/rate/);
    expect(r).toContain("2026-02-01");
  });

  it("placeholder markup flags both drafts; confirmed carries no flag key", () => {
    const p = drafts(postCustomsTransfer(legs(), costs, books(10, "placeholder"), rates));
    expect(p.map((d) => d.placeholder)).toEqual([true, true]);
    const c = drafts(postCustomsTransfer(legs(), costs, books(10, "confirmed"), rates));
    for (const d of c) expect("placeholder" in d).toBe(false);
  });

  it("refuses directions other than co-sg -> co-in, naming them", () => {
    expect(refusal(postCustomsTransfer(legs({ from: "co-in", to: "co-sg" }), costs, books(), rates))).toMatch(/co-in to co-sg/);
    expect(refusal(postCustomsTransfer(legs({ from: "co-sg", to: "co-x" }), costs, books(), rates))).toContain("co-x");
    expect(refusal(postCustomsTransfer(legs({ from: "co-x", to: "co-in" }), costs, books(), rates))).toContain("co-x");
  });

  it("refuses a pair whose quantities differ", () => {
    const [out, into] = legs();
    expect(refusal(postCustomsTransfer([out, { ...into, qty: 3 }], costs, books(), rates))).toBeTruthy();
  });

  it("refuses a pair whose skuIds differ", () => {
    const [out, into] = legs();
    expect(refusal(postCustomsTransfer([out, { ...into, skuId: "sku-b" }], costs, books(), rates))).toBeTruthy();
  });

  it("refuses a pair whose refIds differ", () => {
    const [out, into] = legs();
    expect(postCustomsTransfer([out, { ...into, refId: "OC2" }], costs, books(), rates)).toHaveProperty("refusal");
  });

  it("refuses rows that are not owner changes, have no refId, or zero/positive out qty", () => {
    const [out, into] = legs();
    expect(refusal(postCustomsTransfer([{ ...out, kind: "sale" }, into], costs, books(), rates))).toBeTruthy();
    expect(refusal(postCustomsTransfer([out, { ...into, kind: "receipt" }], costs, books(), rates))).toBeTruthy();
    expect(refusal(postCustomsTransfer([{ ...out, refId: "" }, { ...into, refId: "" }], costs, books(), rates))).toBeTruthy();
    expect(refusal(postCustomsTransfer([{ ...out, qty: 0 }, { ...into, qty: 0 }], costs, books(), rates))).toBeTruthy();
    expect(refusal(postCustomsTransfer([{ ...out, qty: 4 }, { ...into, qty: -4 }], costs, books(), rates))).toBeTruthy();
  });

  it("a reversed pair (in row first) never posts the wrong way round", () => {
    const [out, into] = legs();
    const r = postCustomsTransfer([into, out], costs, books(), rates);
    if ("drafts" in r) expect(r).toEqual(postCustomsTransfer([out, into], costs, books(), rates));
    else expect(r.refusal).toBeTruthy();
  });

  it("missing book, markup, cost or rate is a plain refusal (never a throw)", () => {
    expect(refusal(postCustomsTransfer(legs(), costs, [sg], rates))).toMatch(/book/);
    expect(refusal(postCustomsTransfer(legs(), costs, [inn], rates))).toMatch(/book/);
    expect(refusal(postCustomsTransfer(legs(), costs, books(null), rates))).toMatch(/markup/);
    expect(refusal(postCustomsTransfer(legs(), costs, books(true), rates))).toMatch(/markup/);
    expect(refusal(postCustomsTransfer(legs(), [], books(), rates))).toContain("sku-a");
    expect(refusal(postCustomsTransfer(legs(), costs, books(), []))).toMatch(/SGD to INR/);
  });

  it("a markup of -100 (price zero) is refused, not thrown", () => {
    expect(() => postCustomsTransfer(legs(), costs, books(-100), rates)).not.toThrow();
    expect(postCustomsTransfer(legs(), costs, books(-100), rates)).toHaveProperty("refusal");
  });

  it("transfer above SG's costed stock is costed at the average, not refused", () => {
    const ds = drafts(postCustomsTransfer(legs({ qty: 20 }), costs, books(), rates));
    expect(amountOf(ds[0]!, "5010", "debit")).toBe(2000);
    allValid(ds);
  });

  it("does not mutate frozen inputs and is repeatable", () => {
    const pair = deepFreeze(legs());
    const c = deepFreeze([...costs]);
    const b = deepFreeze(books());
    const rs = deepFreeze([...rates]);
    const a = postCustomsTransfer(pair, c, b, rs);
    expect(postCustomsTransfer(pair, c, b, rs)).toEqual(a);
    allValid(drafts(a));
  });
});

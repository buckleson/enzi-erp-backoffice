import { describe, expect, it } from "vitest";

import type { Book, ChartAccount } from "./books";
import { STARTER_CHART } from "./books";
import { JournalLineSchema, JournalSchema, trialBalance, validateJournal, type Journal, type JournalLine } from "./journal";
import { profitAndLoss, storePnl, tagStore, type ProfitAndLoss } from "./statements";

const book: Book = { companyId: "co-in", currency: "INR", fiscalStartMonth: 4, status: "active", settings: [] };
const L = (account: string, debit: number, credit: number, locationId?: string): JournalLine => ({
  account,
  debit,
  credit,
  ...(locationId !== undefined ? { locationId } : {}),
});
const j = (lines: JournalLine[], over: Partial<Journal> = {}): Journal => ({
  number: "JE-IN-2627-000001",
  companyId: "co-in",
  date: "2026-05-10",
  periodId: "p",
  source: "manual",
  memo: "m",
  lines,
  by: "u",
  at: "2026-05-10",
  ...over,
});
const range = { companyId: "co-in", from: "2026-04-01", to: "2027-03-31" };

/** Starter chart plus founder accounts: an expense heading with a child, a retired expense, an income heading with an other-income child. */
const chart: ChartAccount[] = [
  ...STARTER_CHART,
  { code: "6300", name: "Store running costs", type: "expense", subType: "operating-expense", normal: "debit" },
  { code: "6310", name: "Store rent", type: "expense", subType: "operating-expense", normal: "debit", parentCode: "6300" },
  { code: "6320", name: "Old rent", type: "expense", subType: "operating-expense", normal: "debit", status: "retired" },
  { code: "4300", name: "Founder income", type: "income", subType: "other-income", normal: "credit" },
  { code: "4310", name: "Scrap income", type: "income", subType: "other-income", normal: "credit", parentCode: "4300" },
];

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const noNegZero = (p: ProfitAndLoss) => {
  for (const [k, v] of Object.entries(p)) expect(Object.is(v, -0), `${k} is -0`).toBe(false);
};
const NUMERIC = ["revenue", "cogs", "grossMargin", "ppv", "expenses", "fxNet", "otherIncome", "result"] as const;

describe("validateJournal edges (AC2)", () => {
  it("one bad line gives exactly today's single message", () => {
    expect(validateJournal({ lines: [L("1100", 5, 0), L("9999", 0, 5)] }, book, chart)).toBe("Line 2: account 9999 is not in the chart.");
  });

  it("two bad lines of different kinds, in line order, joined by one space", () => {
    expect(validateJournal({ lines: [L("6320", 5, 0), L("1100", 3, 0), L("6300", 0, 8)] }, book, chart)).toBe(
      "Line 1: 6320 Old rent is retired. Line 3: 6300 Store running costs is a heading; post to one of its accounts.",
    );
  });

  it("three bad lines across unknown, heading and not-a-store keep line numbers of the good lines in between", () => {
    const msg = validateJournal(
      { lines: [L("1100", 1, 0), L("9999", 1, 0), L("6300", 1, 0), L("1100", 0, 1), L("6310", 0, 2, "s9")] },
      book,
      chart,
      ["s1"],
    );
    expect(msg).toBe(
      "Line 2: account 9999 is not in the chart. Line 3: 6300 Store running costs is a heading; post to one of its accounts. Line 5: store s9 is not a store.",
    );
  });

  it("all four kinds in one journal, in line order", () => {
    const msg = validateJournal({ lines: [L("6310", 1, 0, "x"), L("6320", 1, 0), L("9999", 0, 1), L("6300", 0, 1)] }, book, chart, ["s1"]);
    expect(msg).toBe(
      "Line 1: store x is not a store. Line 2: 6320 Old rent is retired. Line 3: account 9999 is not in the chart. Line 4: 6300 Store running costs is a heading; post to one of its accounts.",
    );
  });

  it("a retired account on a reversal is allowed", () => {
    expect(validateJournal({ lines: [L("1100", 5, 0), L("6320", 0, 5)], reversalOf: "JE-1" }, book, chart)).toBeUndefined();
  });

  it("an unknown or heading account on a reversal is still refused", () => {
    expect(validateJournal({ lines: [L("9999", 5, 0), L("1100", 0, 5)], reversalOf: "JE-1" }, book, chart)).toBe(
      "Line 1: account 9999 is not in the chart.",
    );
    expect(validateJournal({ lines: [L("1100", 5, 0), L("6300", 0, 5)], reversalOf: "JE-1" }, book, chart)).toBe(
      "Line 2: 6300 Store running costs is a heading; post to one of its accounts.",
    );
  });

  it("an empty reversalOf does not unlock a retired account", () => {
    expect(validateJournal({ lines: [L("6320", 5, 0), L("1100", 0, 5)], reversalOf: "" }, book, chart)).toBe("Line 1: 6320 Old rent is retired.");
  });

  it("store ids are not checked when storeIds is undefined", () => {
    expect(validateJournal({ lines: [L("6310", 5, 0, "anything"), L("1100", 0, 5)] }, book, chart)).toBeUndefined();
  });

  it("with storeIds = [] any locationId is refused, untagged lines pass", () => {
    expect(validateJournal({ lines: [L("6310", 5, 0, "s1"), L("1100", 0, 5)] }, book, chart, [])).toBe("Line 1: store s1 is not a store.");
    expect(validateJournal({ lines: [L("6310", 5, 0), L("1100", 0, 5)] }, book, chart, [])).toBeUndefined();
  });

  it("the default chart is the starter chart: a founder account is unknown without the chart", () => {
    expect(validateJournal({ lines: [L("6310", 5, 0), L("1100", 0, 5)] }, book)).toBe("Line 1: account 6310 is not in the chart.");
  });

  it("amount errors come after account errors", () => {
    // Line 1 has a bad amount, line 2 a bad account: the account problem wins.
    expect(validateJournal({ lines: [L("1100", 5.5, 0), L("9999", 0, 5)] }, book, chart)).toBe("Line 2: account 9999 is not in the chart.");
    // Accounts fine: the amount check still runs.
    expect(validateJournal({ lines: [L("1100", 5.5, 0), L("6310", 0, 5)] }, book, chart)).toBe("Line 1: amounts must be whole minor units.");
    expect(validateJournal({ lines: [L("1100", -1, 0), L("6310", 0, 5)] }, book, chart)).toBe("Line 1: amounts must be above zero.");
  });

  it("locationId empty string is rejected by the schema; absent and non-empty parse", () => {
    expect(JournalLineSchema.safeParse({ account: "6310", debit: 5, credit: 0, locationId: "" }).success).toBe(false);
    expect(JournalLineSchema.safeParse({ account: "6310", debit: 5, credit: 0, locationId: "s" }).success).toBe(true);
    expect(JournalLineSchema.safeParse({ account: "6310", debit: 5, credit: 0 }).success).toBe(true);
    expect(JournalSchema.safeParse(j([L("6310", 5, 0, ""), L("1100", 0, 5)])).success).toBe(false);
  });
});

describe("trialBalance edges (AC3)", () => {
  const js = [
    j([L("6310", 50, 0, "s1"), L("1100", 0, 50)]),
    j([L("6310", 20, 0, "s2"), L("1100", 0, 20)], { number: "2" }),
    j([L("6310", 4, 0), L("1100", 0, 4)], { number: "3" }),
    j([L("6310", 1000, 0, "s1"), L("1100", 0, 1000)], { number: "4", companyId: "co-sg" }),
  ];
  const rentFor = (locationId?: string | null) =>
    trialBalance(js, locationId === undefined ? range : { ...range, locationId }, chart).find((r) => r.code === "6310")?.debit;

  it("string keeps that location, null keeps untagged, absent keeps all, within one company", () => {
    expect(rentFor("s1")).toBe(50);
    expect(rentFor("s2")).toBe(20);
    expect(rentFor(null)).toBe(4);
    expect(rentFor()).toBe(74);
  });

  it("the other company's tagged lines never leak in", () => {
    expect(trialBalance(js, { ...range, companyId: "co-sg", locationId: "s1" }, chart).map((r) => [r.code, r.debit, r.credit])).toEqual([["6310", 1000, 0]]);
    expect(trialBalance(js, { ...range, companyId: "co-sg", locationId: null }, chart).map((r) => [r.code, r.debit, r.credit])).toEqual([["1100", 0, 1000]]);
    expect(trialBalance(js, { ...range, companyId: "co-sg", locationId: "s2" }, chart)).toEqual([]);
  });

  it("a location filter with no match gives []", () => {
    expect(trialBalance(js, { ...range, locationId: "s404" }, chart)).toEqual([]);
  });

  it("the location filter applies to the opening balance too", () => {
    const early = [...js, j([L("6310", 9, 0, "s1"), L("1100", 0, 9)], { number: "5", date: "2026-03-01" })];
    const row = trialBalance(early, { ...range, locationId: "s1" }, chart).find((r) => r.code === "6310")!;
    expect(row).toMatchObject({ opening: 9, debit: 50, closing: 59 });
    expect(trialBalance(early, { ...range, locationId: "s2" }, chart).find((r) => r.code === "6310")!.opening).toBe(0);
  });

  it("rows stay sorted by code with unknown codes mixed in", () => {
    const rows = trialBalance([j([L("7777", 3, 0), L("6310", 2, 0), L("0500", 1, 0), L("1100", 0, 6)])], range, chart);
    expect(rows.map((r) => r.code)).toEqual(["0500", "1100", "6310", "7777"]);
    expect(rows.filter((r) => r.name === "Unknown account").map((r) => r.code)).toEqual(["0500", "7777"]);
  });

  it("an unknown code carries no type, sub-type or parent; its balance is debit minus credit", () => {
    const row = trialBalance([j([L("1100", 3, 0), L("7777", 0, 3)])], range, chart).find((r) => r.code === "7777")!;
    expect(row).toEqual({ code: "7777", name: "Unknown account", opening: 0, debit: 0, credit: 3, closing: -3 });
  });

  it("a founder account under a heading carries its type, sub-type and parent; a starter account has no parentCode key", () => {
    const rows = trialBalance([j([L("6310", 5, 0), L("4310", 0, 2), L("1100", 0, 3)])], range, chart);
    expect(rows.find((r) => r.code === "6310")).toMatchObject({ name: "Store rent", type: "expense", subType: "operating-expense", parentCode: "6300" });
    expect(rows.find((r) => r.code === "4310")).toMatchObject({ name: "Scrap income", type: "income", subType: "other-income", parentCode: "4300", closing: 2 });
    const bank = rows.find((r) => r.code === "1100")!;
    expect(bank).toMatchObject({ type: "asset", subType: "cash" });
    expect(bank).not.toHaveProperty("parentCode");
  });

  it("an empty range (from after to) gives []; from == to keeps that day", () => {
    expect(trialBalance(js, { ...range, from: "2026-05-11", to: "2026-05-10" }, chart)).toEqual([]);
    expect(trialBalance(js, { ...range, from: "2026-05-10", to: "2026-05-10" }, chart).length).toBe(2);
  });

  it("does not mutate frozen input", () => {
    expect(() => trialBalance(deepFreeze(js.map((x) => structuredClone(x))), { ...range, locationId: "s1" }, chart)).not.toThrow();
  });
});

describe("profitAndLoss edges (AC4)", () => {
  const js = [
    j([L("1100", 1000, 0), L("4000", 0, 1000)]),
    j([L("4050", 100, 0), L("1100", 0, 100)], { number: "2" }),
    j([L("5000", 400, 0), L("1300", 0, 400)], { number: "3" }),
    j([L("6310", 50, 0), L("1100", 0, 50)], { number: "4" }),
    j([L("1100", 30, 0), L("4310", 0, 30)], { number: "5" }),
  ];

  it("founder other-income goes to otherIncome (not revenue), founder expense to expenses; returns net off sales", () => {
    const p = profitAndLoss(trialBalance(js, range, chart), chart);
    expect(p).toEqual({ revenue: 900, cogs: 400, grossMargin: 500, marginPct: 55.6, ppv: 0, expenses: 50, fxNet: 0, otherIncome: 30, result: 480 });
  });

  it("returns equal to sales give revenue 0, marginPct null, no -0", () => {
    const p = profitAndLoss(trialBalance([js[0]!, j([L("4050", 1000, 0), L("1100", 0, 1000)], { number: "2" })], range, chart), chart);
    expect(p.revenue).toBe(0);
    expect(p.marginPct).toBeNull();
    noNegZero(p);
  });

  it("returns above sales give negative revenue", () => {
    const p = profitAndLoss(trialBalance([j([L("1100", 100, 0), L("4000", 0, 100)]), j([L("4050", 150, 0), L("1100", 0, 150)], { number: "2" })], range, chart), chart);
    expect(p.revenue).toBe(-50);
    expect(p.marginPct).toBe(100);
  });

  it("sub-type wins over the code range for chart accounts", () => {
    const c: ChartAccount[] = [
      ...STARTER_CHART,
      { code: "6400", name: "Store freight-in", type: "expense", subType: "cost-of-sales", normal: "debit" },
      { code: "6950", name: "FX loss 2", type: "expense", subType: "exchange-loss", normal: "debit" },
      { code: "7000", name: "Admin", type: "expense", subType: "operating-expense", normal: "debit" },
    ];
    const p = profitAndLoss(trialBalance([j([L("6400", 10, 0), L("6950", 20, 0), L("7000", 40, 0), L("1100", 0, 70)])], range, c), c);
    expect(p).toMatchObject({ cogs: 10, fxNet: -20, expenses: 40 });
  });

  it("(a) unknown code in 6000-6899 is an operating expense; other unknown codes are in no line", () => {
    const rows = trialBalance([j([L("6899", 7, 0), L("6000", 0, 0), L("5999", 11, 0), L("6950", 13, 0), L("7777", 17, 0), L("1100", 0, 48)])], range, chart);
    const p = profitAndLoss(rows, chart);
    expect(p).toEqual({ revenue: 0, cogs: 0, grossMargin: 0, marginPct: null, ppv: 0, expenses: 7, fxNet: 0, otherIncome: 0, result: -7 });
  });

  it("an account whose movement cancels in the range gives no -0 anywhere", () => {
    const p = profitAndLoss(
      trialBalance([j([L("4000", 100, 0), L("4000", 0, 100), L("6310", 5, 0), L("6310", 0, 5), L("4310", 3, 0), L("4310", 0, 3)])], range, chart),
      chart,
    );
    noNegZero(p);
    expect(p.result).toBe(0);
  });

  it("empty rows give all zeros and null margin, no -0", () => {
    const p = profitAndLoss([], chart);
    expect(p.marginPct).toBeNull();
    noNegZero(p);
  });
});

describe("storePnl edges (AC6)", () => {
  const js = [
    j([L("1100", 1000, 0), L("4000", 0, 1000, "s1")]),
    j([L("4050", 100, 0, "s1"), L("1100", 0, 100)], { number: "2" }),
    j([L("1100", 500, 0), L("4000", 0, 500, "s2")], { number: "3" }),
    j([L("5000", 300, 0, "s2"), L("1300", 0, 300)], { number: "4" }),
    j([L("6310", 50, 0, "s1"), L("6310", 25, 0, "s2"), L("6310", 5, 0), L("6310", 7, 0, "gone"), L("1100", 0, 87)], { number: "5" }),
    j([L("1100", 30, 0), L("4310", 0, 30, "s2")], { number: "6" }),
    j([L("1100", 40, 0), L("4310", 0, 40)], { number: "7" }),
    j([L("6899", 9, 0, "s1"), L("1100", 0, 9)], { number: "8" }),
    j([L("5100", 6, 0), L("1100", 0, 6)], { number: "9" }),
    j([L("1100", 12, 0), L("4900", 0, 12, "s3")], { number: "10" }),
    j([L("6310", 999, 0, "s1"), L("1100", 0, 999)], { number: "11", companyId: "co-sg" }),
    j([L("6310", 888, 0, "s1"), L("1100", 0, 888)], { number: "12", date: "2027-04-01" }),
  ];
  const ids = ["s3", "s1", "s2", "s-empty"];

  it("column order follows storeIds, then none, then total", () => {
    expect(storePnl(js, range, ids, chart).map((c) => c.key)).toEqual(["s3", "s1", "s2", "s-empty", "none", "total"]);
  });

  it("no stores gives none and total only, and they are equal", () => {
    const cols = storePnl(js, range, [], chart);
    expect(cols.map((c) => c.key)).toEqual(["none", "total"]);
    expect(cols[0]!.pnl).toEqual(cols[1]!.pnl);
  });

  it("stores + none = total for every numeric field, founder accounts included", () => {
    const cols = storePnl(js, range, ids, chart);
    const by = Object.fromEntries(cols.map((c) => [c.key, c.pnl]));
    for (const k of NUMERIC) {
      const parts = [...ids, "none"].reduce((n, id) => n + by[id]![k], 0);
      expect(parts, k).toBe(by.total![k]);
    }
    expect(by.s1).toMatchObject({ revenue: 900, expenses: 59 });
    expect(by.s2).toMatchObject({ revenue: 500, cogs: 300, expenses: 25, otherIncome: 30 });
    expect(by.s3).toMatchObject({ fxNet: 12 });
    // Untagged, plus the "gone" tag folded into none.
    expect(by.none).toMatchObject({ expenses: 12, otherIncome: 40, ppv: 6 });
  });

  it("total = profitAndLoss(trialBalance(all)), other company and out-of-range left out", () => {
    const total = storePnl(js, range, ids, chart).find((c) => c.key === "total")!.pnl;
    expect(total).toEqual(profitAndLoss(trialBalance(js, range, chart), chart));
    expect(total.expenses).toBe(96);
  });

  it("(b) a tag not in storeIds goes to none", () => {
    const cols = storePnl([j([L("6310", 7, 0, "gone"), L("1100", 0, 7)])], range, ["s1"], chart);
    expect(cols.map((c) => [c.key, c.pnl.expenses])).toEqual([
      ["s1", 0],
      ["none", 7],
      ["total", 7],
    ]);
  });

  it("a store with no activity gives all zeros, null margin, never -0", () => {
    const p = storePnl(js, range, ids, chart).find((c) => c.key === "s-empty")!.pnl;
    expect(p).toEqual({ revenue: 0, cogs: 0, grossMargin: 0, marginPct: null, ppv: 0, expenses: 0, fxNet: 0, otherIncome: 0, result: 0 });
    noNegZero(p);
  });

  it("marginPct is null for a column with zero revenue and a number where revenue exists", () => {
    const by = Object.fromEntries(storePnl(js, range, ids, chart).map((c) => [c.key, c.pnl]));
    expect(by.s3!.marginPct).toBeNull();
    expect(by.none!.marginPct).toBeNull();
    expect(by.s1!.marginPct).toBe(100);
    expect(by.s2!.marginPct).toBe(40);
    expect(typeof by.total!.marginPct).toBe("number");
  });

  it("no column carries -0", () => {
    for (const c of storePnl(js, range, ids, chart)) noNegZero(c.pnl);
  });

  it("does not mutate frozen input journals", () => {
    const frozen = deepFreeze(structuredClone(js));
    expect(() => storePnl(frozen, range, ids, chart)).not.toThrow();
    expect(frozen).toEqual(js);
  });
});

describe("tagStore edges (AC7)", () => {
  const draft = {
    memo: "keep me",
    lines: [
      L("1100", 100, 0),
      L("2200", 0, 9),
      L("4000", 0, 80),
      L("6310", 5, 0),
      L("4310", 0, 16),
      L("3000", 0, 0),
      L("9999", 0, 0),
    ],
  };

  it("only income and expense lines get the tag; asset, liability, equity and unknown untouched", () => {
    const t = tagStore(draft, "s1", chart);
    expect(t.lines.map((l) => l.locationId)).toEqual([undefined, undefined, "s1", "s1", "s1", undefined, undefined]);
    for (const i of [0, 1, 5, 6]) expect(t.lines[i]).toBe(draft.lines[i]);
  });

  it("does not mutate input; count, order, amounts and other fields preserved", () => {
    const frozen = deepFreeze(structuredClone(draft));
    const t = tagStore(frozen, "s1", chart);
    expect(frozen).toEqual(draft);
    expect(t).not.toBe(frozen);
    expect(t.memo).toBe("keep me");
    expect(t.lines.map((l) => [l.account, l.debit, l.credit])).toEqual(draft.lines.map((l) => [l.account, l.debit, l.credit]));
  });

  it("founder accounts are classified through the given chart; the default chart leaves them untagged", () => {
    expect(tagStore(draft, "s1", chart).lines[3]!.locationId).toBe("s1");
    expect(tagStore(draft, "s1").lines[3]).not.toHaveProperty("locationId");
    expect(tagStore(draft, "s1").lines[4]).not.toHaveProperty("locationId");
    expect(tagStore(draft, "s1").lines[2]!.locationId).toBe("s1");
  });

  it("re-tagging replaces the store on income/expense lines but leaves an existing tag on a balance-sheet line", () => {
    const pre = { lines: [L("1100", 5, 0, "old"), L("4000", 0, 5, "old")] };
    expect(tagStore(pre, "s2", chart).lines.map((l) => l.locationId)).toEqual(["old", "s2"]);
  });

  it("an empty draft gives an empty copy", () => {
    expect(tagStore({ lines: [] }, "s1", chart)).toEqual({ lines: [] });
  });
});

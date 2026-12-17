import { profitAndLoss, storePnl, type ProfitAndLoss } from "@enzi/domain/finance/statements";
import { trialBalance, type Journal } from "@enzi/domain/finance/journal";

import { storeIdsOf } from "./chart/data";
import { loadPostingData, pendingPostings } from "./posting";

beforeEach(() => localStorage.clear());

const strip = (drafts: ReturnType<typeof pendingPostings>["drafts"]) =>
  drafts.map((d) => ({ ...d, lines: d.lines.map(({ locationId: _l, ...rest }) => rest) }));
const tagsOf = (p: ReturnType<typeof pendingPostings>) => p.drafts.flatMap((d) => d.lines.flatMap((l) => (l.locationId ? [l.locationId] : [])));

describe("store tags on the seed run", () => {
  it("tags something, and untagged drafts equal the run without locations", async () => {
    const data = await loadPostingData();
    const withLoc = pendingPostings(data);
    const without = pendingPostings({ ...data, locations: undefined });
    expect(tagsOf(without)).toEqual([]);
    expect(tagsOf(withLoc).length).toBeGreaterThan(0);
    expect(strip(withLoc.drafts)).toEqual(strip(without.drafts));
    expect(withLoc.exceptions).toEqual(without.exceptions);
  });

  it("the company P&L equals the store and none columns of the store P&L", async () => {
    const data = await loadPostingData();
    const drafts = pendingPostings(data).drafts;
    const journals = drafts.map((d, i) => ({ ...d, number: `JE-${i}`, periodId: "p", by: "u", at: "2026-01-01T00:00:00Z" })) as unknown as Journal[];
    const range = { companyId: "co-in", from: "2026-04-01", to: "2027-03-31" };
    const stores = storeIdsOf(data.locations!);
    const cols = storePnl(journals, range, stores, data.chart);
    const company = profitAndLoss(trialBalance(journals, range, data.chart), data.chart);
    const parts = cols.filter((c) => c.key !== "total");
    const keys = ["ppv", "expenses", "fxNet", "otherIncome", "result"] as const satisfies readonly (keyof ProfitAndLoss)[];
    for (const k of keys) expect(parts.reduce((n, c) => n + c.pnl[k], 0)).toBe(company[k]);
    expect(company.result).not.toBe(0);
  });
});

describe("edge cases", () => {
  it("a POS sale at a non-store location is untagged", async () => {
    const data = await loadPostingData();
    const locations = data.locations!.map((l) => (l.kind === "store" ? { ...l, kind: "office" as const } : l));
    expect(tagsOf(pendingPostings({ ...data, locations }))).toEqual([]);
  });

  it("a store with no status is tagged", async () => {
    const data = await loadPostingData();
    const locations = data.locations!.map((l) => {
      const { status: _s, ...rest } = l;
      return rest as typeof l;
    });
    expect(tagsOf(pendingPostings({ ...data, locations })).length).toBeGreaterThan(0);
  });

  it("a credit note without a return is untagged and never throws", async () => {
    const data = await loadPostingData();
    const p = pendingPostings({ ...data, returns: [] });
    const lines = p.drafts.filter((d) => d.source.type === "credit-note").flatMap((d) => d.lines);
    expect(lines.every((l) => !l.locationId)).toBe(true);
    expect(p.exceptions.every((e) => e.reason.length > 0)).toBe(true);
  });

  it("a draft with two unknown accounts gives one exception naming both lines", async () => {
    const data = await loadPostingData();
    const first = pendingPostings(data).drafts.find((d) => d.source.type === "pos-invoice")!;
    const chart = data.chart!.filter((c) => c.code !== first.lines[0]!.account && c.code !== first.lines[1]!.account);
    const p = pendingPostings({ ...data, chart });
    const ex = p.exceptions.filter((e) => e.sourceType === first.source.type && e.sourceId === first.source.id);
    expect(ex).toHaveLength(1);
    expect(ex[0]!.reason).toMatch(/Line 1: account \S+ is not in the chart\./);
    expect(ex[0]!.reason).toMatch(/Line 2: account \S+ is not in the chart\./);
  });
});

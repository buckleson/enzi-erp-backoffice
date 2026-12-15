import { describe, expect, it } from "vitest";

import { PER_GROUP, searchAll, type SearchData } from "./search";

const runs = Array.from({ length: 7 }, (_, n) => ({ id: `PMT-SG-000${n + 1}`, number: `PMT-SG-000${n + 1}`, payDate: "2026-12-05", status: "paid" }));
const d = {
  pos: [], suppliers: [], materials: [], requisitions: [], rfqs: [], samples: [],
  journals: [
    { id: "JE-SG-2627-0001", number: "JE-SG-2627-0001", date: "2026-12-01", memo: "Rent" },
    { id: "JE-IN-2627-0002", number: "JE-IN-2627-0002", date: "2026-12-02" },
  ],
  paymentRuns: runs,
  landedCosts: [{ id: "lc-1", number: "LC-000001", status: "draft" }],
} as unknown as SearchData;

const finance = { role: "finance" as const };
const labels = (q: string, user: Parameters<typeof searchAll>[2] = finance) => searchAll(d, q, user).map((r) => r.label);

describe("Money search edges (AC6)", () => {
  it("partial number match is case-insensitive", () => {
    expect(labels("pmt-sg-000")).toHaveLength(PER_GROUP);
    expect(labels("PMT-SG-0003")).toEqual(["PMT-SG-0003"]);
    expect(labels("je-in")).toEqual(["JE-IN-2627-0002"]);
    expect(labels("Lc-00000")).toEqual(["LC-000001"]);
  });

  it("surrounding whitespace is trimmed", () => {
    expect(labels("  pmt-sg-0007  ")).toEqual(["PMT-SG-0007"]);
  });

  it("caps payment runs at five per group, newest number first", () => {
    expect(labels("pmt-")).toEqual(["PMT-SG-0007", "PMT-SG-0006", "PMT-SG-0005", "PMT-SG-0004", "PMT-SG-0003"]);
  });

  it("matches the number only, not the memo or status", () => {
    expect(labels("rent")).toEqual([]);
    expect(labels("paid")).toEqual([]);
  });

  it("result hrefs, groups and subs per kind", () => {
    const by = (q: string) => searchAll(d, q, finance)[0];
    expect(by("je-sg")).toMatchObject({ id: "je-JE-SG-2627-0001", group: "Journals", href: "/money/journals/view?id=JE-SG-2627-0001", sub: "2026-12-01 · Rent" });
    expect(by("je-in")?.sub).toBe("2026-12-02");
    expect(by("pmt-sg-0001")).toMatchObject({ group: "Payment runs", href: "/money/payment-runs/view?id=PMT-SG-0001", sub: "2026-12-05 · Paid" });
    expect(by("lc-")).toMatchObject({ group: "Landed costs", href: "/money/landed-costs/view?id=lc-1", sub: "Draft" });
  });

  it("empty and whitespace-only queries give nothing", () => {
    expect(labels("")).toEqual([]);
    expect(labels(" \t ")).toEqual([]);
  });

  it("no Money results for a designer, an inactive finance user, an inactive founder, or nobody signed in", () => {
    expect(labels("pmt-", { role: "designer" })).toEqual([]);
    expect(labels("pmt-", { role: "finance", status: "inactive" })).toEqual([]);
    expect(labels("pmt-", { role: "founder", status: "inactive" })).toEqual([]);
    expect(labels("pmt-", null)).toEqual([]);
    expect(searchAll(d, "pmt-", undefined)).toEqual([]);
  });

  it("an active finance user explicitly marked active still sees them", () => {
    expect(labels("lc-", { role: "finance", status: "active" })).toEqual(["LC-000001"]);
  });

  it("missing Money lists do not crash and give nothing", () => {
    const bare = { pos: [], suppliers: [], materials: [], requisitions: [], rfqs: [], samples: [] } as unknown as SearchData;
    expect(searchAll(bare, "pmt-", finance)).toEqual([]);
  });
});

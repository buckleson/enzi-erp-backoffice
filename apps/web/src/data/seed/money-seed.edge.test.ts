// S6.11 edges: the money seeds (books and FY 2026-27 periods) are valid and match ADR-053/056/057.
import { bookProblem, BookSchema, SETTING_KEYS } from "@enzi/domain/finance/books";
import { bookPeriods, PeriodSchema } from "@enzi/domain/finance/calendar";
import { describe, expect, it } from "vitest";

import companies from "./companies.json";
import books from "./money/books.json";
import periods from "./money/periods.json";
import users from "./users.json";

const TODAY = "2026-12-14";
const LIVE = ["co-sg", "co-in"];

describe("books seed", () => {
  it.each(books.map((b) => [b.id, b] as const))("%s parses with BookSchema and has a name", (_, b) => {
    expect(() => BookSchema.parse(b)).not.toThrow();
    expect(b.name.trim()).not.toBe("");
    expect(b.id).toBe(b.companyId);
  });

  it("ids are unique: SG, IN, third country", () => {
    expect(books.map((b) => b.id)).toEqual(["co-sg", "co-in", "co-x"]);
  });

  it.each(LIVE)("%s is live, matches the company currency and name, April start, both settings placeholder", (id) => {
    const b = books.find((x) => x.id === id)!;
    const c = companies.find((x) => x.id === id)!;
    expect(b).toMatchObject({ status: "active", currency: c.currency, name: c.name, fiscalStartMonth: 4 });
    expect(bookProblem(BookSchema.parse(b))).toBeUndefined();
    expect(b.settings.map((s) => s.key).sort()).toEqual([...SETTING_KEYS].sort());
    for (const s of b.settings) expect(s.status).toBe("placeholder");
    expect(b.settings.find((s) => s.key === "transferMarkupPct")?.value).toBe(10);
    expect(b.settings.find((s) => s.key === "importIgstRecoverable")?.value).toBe(true);
    for (const s of b.settings) expect(s).not.toHaveProperty("confirmedBy");
  });

  it("the third-country book is a draft that cannot take postings", () => {
    const x = BookSchema.parse(books.find((b) => b.id === "co-x"));
    expect(x.status).toBe("draft");
    expect(bookProblem(x)).toEqual(expect.any(String));
    expect(companies.some((c) => c.id === "co-x")).toBe(false);
  });
});

describe("periods seed", () => {
  it("every row parses with PeriodSchema and ids are unique", () => {
    for (const p of periods) expect(() => PeriodSchema.parse(p), p.id).not.toThrow();
    expect(new Set(periods.map((p) => p.id)).size).toBe(periods.length);
  });

  it("only the two live books have periods, 12 each, none for co-x", () => {
    expect(periods).toHaveLength(24);
    for (const id of LIVE) expect(periods.filter((p) => p.companyId === id)).toHaveLength(12);
    expect(periods.some((p) => p.companyId === "co-x")).toBe(false);
  });

  it.each(LIVE)("%s periods match the FY 2026-27 calendar exactly (ids, no, start, end)", (id) => {
    const want = bookPeriods(id, 4, 2026).map(({ id: pid, no, start, end, fiscalYear }) => ({ id: pid, no, start, end, fiscalYear }));
    const got = periods.filter((p) => p.companyId === id).map(({ id: pid, no, start, end, fiscalYear }) => ({ id: pid, no, start, end, fiscalYear }));
    expect(got.sort((a, b) => a.no - b.no)).toEqual(want);
  });

  it.each(LIVE)("%s: Apr–Oct 2026 closed, Nov 2026–Mar 2027 open; boundary months on the right side", (id) => {
    const of = (start: string) => periods.find((p) => p.companyId === id && p.start === start)!;
    expect(of("2026-04-01").status).toBe("closed");
    expect(of("2026-10-01").status).toBe("closed");
    expect(of("2026-11-01").status).toBe("open");
    expect(of("2027-03-01").status).toBe("open");
    for (const p of periods.filter((x) => x.companyId === id)) expect(p.status, p.id).toBe(p.end <= "2026-10-31" ? "closed" : "open");
  });

  it("closed periods: closedBy is a real finance/founder user, closedAt is a real past time after the period ended", () => {
    const closers = users.filter((u) => u.role === "finance" || u.role === "founder").map((u) => u.id);
    for (const p of periods.filter((x) => x.status === "closed")) {
      expect(closers, p.id).toContain(p.closedBy);
      expect(p.closedAt, p.id).toEqual(expect.any(String));
      const at = new Date(p.closedAt!);
      expect(Number.isNaN(at.getTime()), p.id).toBe(false);
      expect(p.closedAt!.slice(0, 10) > p.end, p.id).toBe(true);
      expect(p.closedAt!.slice(0, 10) <= TODAY, p.id).toBe(true);
    }
  });

  it("open periods carry no close stamp; no period has reopens yet", () => {
    for (const p of periods) {
      if (p.status === "open") {
        expect(p.closedBy, p.id).toBeUndefined();
        expect(p.closedAt, p.id).toBeUndefined();
      }
      expect(p.reopens, p.id).toEqual([]);
    }
  });

  it("the open periods include today, so live posting works on the seed", () => {
    for (const id of LIVE) {
      const p = periods.find((x) => x.companyId === id && x.start <= TODAY && TODAY <= x.end);
      expect(p?.status, id).toBe("open");
    }
  });
});

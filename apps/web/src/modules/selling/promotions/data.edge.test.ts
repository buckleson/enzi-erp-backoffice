// S-G.7 edges: promotionStatus around the start and end days, describePromotion for every kind x styles, and the repo key.
import { localToday } from "@enzi/domain/dates";
import { PROMOTION_KINDS, type Promotion } from "@enzi/domain/sales/promotion";

import { describePromotion, promotionRepo, promotionStatus } from "./data";

describe("promotionStatus", () => {
  const p = { startsOn: "2026-12-17", endsOn: "2027-01-17" };

  it.each([
    ["the day before the start", "2026-12-16", "scheduled"],
    ["the start day", "2026-12-17", "live"],
    ["a day in the middle", "2026-12-31", "live"],
    ["the end day", "2027-01-17", "live"],
    ["the day after the end", "2027-01-18", "ended"],
    ["a year later", "2028-01-01", "ended"],
  ] as const)("%s (%s) is %s", (_, today, want) => {
    expect(promotionStatus(p, today)).toBe(want);
  });

  it("a one-day promotion is live only on that day", () => {
    const one = { startsOn: "2026-12-25", endsOn: "2026-12-25" };
    expect(promotionStatus(one, "2026-12-24")).toBe("scheduled");
    expect(promotionStatus(one, "2026-12-25")).toBe("live");
    expect(promotionStatus(one, "2026-12-26")).toBe("ended");
  });

  it("crosses a month and a year boundary by string order", () => {
    const p2 = { startsOn: "2026-12-31", endsOn: "2027-01-01" };
    expect(promotionStatus(p2, "2026-12-30")).toBe("scheduled");
    expect(promotionStatus(p2, "2027-01-01")).toBe("live");
    expect(promotionStatus(p2, "2027-01-02")).toBe("ended");
  });

  it("at 00:30 IST the local today is already the start day (runs with TZ=Asia/Kolkata)", () => {
    // 2026-12-16T19:00Z = 2026-12-17 00:30 IST; the UTC date is still the 16th.
    const now = new Date("2026-12-16T19:00:00.000Z");
    const today = localToday(now);
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Kolkata") expect(today).toBe("2026-12-17");
    expect(promotionStatus(p, today)).toBe(today === "2026-12-17" ? "live" : "scheduled");
  });

  it("at 23:59 IST on the end day it is still live; at 00:00 IST the next day it has ended", () => {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone !== "Asia/Kolkata") return;
    expect(promotionStatus(p, localToday(new Date("2027-01-17T18:29:00.000Z")))).toBe("live");
    expect(promotionStatus(p, localToday(new Date("2027-01-17T18:30:00.000Z")))).toBe("ended");
  });
});

describe("describePromotion", () => {
  const base = { id: "x", name: "x", startsOn: "2026-12-01", endsOn: "2026-12-31" };
  const make = (kind: Promotion["kind"], styleCodes: string[]): Promotion => {
    switch (kind) {
      case "code":
        return { ...base, kind, pct: 10, code: "ENZI10", styleCodes };
      case "buy-x-get-y":
        return { ...base, kind, pct: 100, buyQty: 2, getQty: 1, styleCodes };
      case "price-drop":
        return { ...base, kind, pct: 20, styleCodes };
      case "member":
        return { ...base, kind, pct: 15, styleCodes };
    }
  };
  const names: Record<string, string> = { "pace-tee": "Pace Tee", "shift-hoodie": "Shift Hoodie", "flex-jogger": "Flex Jogger" };
  const styleName = (c: string) => names[c] ?? c;

  const want: Record<Promotion["kind"], [string, string, string]> = {
    code: ["10% off with code ENZI10", "10% off with code ENZI10 on Pace Tee", "10% off with code ENZI10 on Pace Tee, Shift Hoodie, Flex Jogger"],
    "buy-x-get-y": ["Buy 2 get 1 free on anything", "Buy 2 get 1 free on Pace Tee", "Buy 2 get 1 free on Pace Tee, Shift Hoodie, Flex Jogger"],
    "price-drop": ["20% off everything", "20% off on Pace Tee", "20% off on Pace Tee, Shift Hoodie, Flex Jogger"],
    member: ["15% off for members", "15% off for members on Pace Tee", "15% off for members on Pace Tee, Shift Hoodie, Flex Jogger"],
  };
  const SCOPES: [string, string[], 0 | 1 | 2][] = [
    ["no styles", [], 0],
    ["one style", ["pace-tee"], 1],
    ["many styles", ["pace-tee", "shift-hoodie", "flex-jogger"], 2],
  ];

  for (const kind of PROMOTION_KINDS) {
    it.each(SCOPES)(`${kind} with %s`, (_, styleCodes, i) => {
      const s = describePromotion(make(kind, styleCodes), styleName);
      expect(s).toBe(want[kind][i]);
      expect(s).not.toMatch(/undefined|null|NaN/);
    });
  }

  it("without a styleName it falls back to the style code", () => {
    expect(describePromotion(make("price-drop", ["pace-tee"]))).toBe("20% off on pace-tee");
  });

  it("buy X get Y below 100% says the percent instead of free", () => {
    expect(describePromotion({ ...make("buy-x-get-y", []), pct: 50 })).toBe("Buy 2 get 1 at 50% off on anything");
  });

  it("a member birthday offer with styles keeps both parts", () => {
    expect(describePromotion({ ...make("member", ["pace-tee"]), birthday: true }, styleName)).toBe("15% off for members in their birthday month on Pace Tee");
  });

  it("a decimal percent is shown as given", () => {
    expect(describePromotion({ ...make("price-drop", []), pct: 12.5 })).toBe("12.5% off everything");
  });
});

describe("promotionRepo", () => {
  beforeEach(() => localStorage.clear());

  it("reads the seed and writes to enzi:v1:promotions with stamps", async () => {
    expect((await promotionRepo.list({ pageSize: 100 })).total).toBe(4);
    const row = await promotionRepo.create({ name: "T", kind: "price-drop", pct: 5, styleCodes: [], startsOn: "2026-12-01", endsOn: "2026-12-02" });
    const stored = JSON.parse(localStorage.getItem("enzi:v1:promotions") ?? "[]") as Array<{ id: string; createdAt: string; updatedAt: string }>;
    const saved = stored.find((r) => r.id === row.id)!;
    expect(saved.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(saved.updatedAt).toBe(saved.createdAt);
  });

  it("rejects a row the schema rejects (end before start)", async () => {
    await expect(promotionRepo.create({ name: "T", kind: "price-drop", pct: 5, styleCodes: [], startsOn: "2026-12-02", endsOn: "2026-12-01" })).rejects.toThrow();
  });
});

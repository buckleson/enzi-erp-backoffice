// S-G.7 edges: the four seeded promotions parse, have the stated statuses on the demo dates, and their codes are unique.
import { PromotionSchema } from "@enzi/domain/sales/promotion";
import { describe, expect, it } from "vitest";

import { promotionStatus } from "@/src/modules/selling/promotions/data";

import seed from "./seed/selling/promotions.json";
import styles from "./seed/stock/styles.json";

const rows = seed.map((r) => PromotionSchema.parse(r));
const byId = (id: string) => rows.find((r) => r.id === id)!;

describe("promotions seed", () => {
  it("every row parses and ids are unique", () => {
    expect(rows).toHaveLength(4);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  it("ENZI10 is a 10% code offer on every style", () => {
    expect(byId("promo-enzi10")).toMatchObject({ kind: "code", pct: 10, code: "ENZI10", styleCodes: [] });
  });

  it("buy 2 get 1 free on pace-tee", () => {
    expect(byId("promo-tees-b2g1")).toMatchObject({ kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["pace-tee"] });
  });

  it("a 20% price drop on shift-hoodie from 2026-12-17", () => {
    expect(byId("promo-hoodie-drop")).toMatchObject({ kind: "price-drop", pct: 20, styleCodes: ["shift-hoodie"], startsOn: "2026-12-17" });
  });

  it("a 15% member birthday offer", () => {
    expect(byId("promo-birthday")).toMatchObject({ kind: "member", pct: 15, birthday: true });
  });

  it.each(["2026-12-11", "2026-12-13", "2026-12-16"])("on %s three are live and the hoodie drop is scheduled", (today) => {
    const status = Object.fromEntries(rows.map((r) => [r.id, promotionStatus(r, today)]));
    expect(status).toEqual({ "promo-enzi10": "live", "promo-tees-b2g1": "live", "promo-hoodie-drop": "scheduled", "promo-birthday": "live" });
  });

  it("codes are unique (case-insensitive, trimmed) and only code offers carry one", () => {
    const codes = rows.filter((r) => r.code !== undefined).map((r) => r.code!.trim().toLowerCase());
    expect(new Set(codes).size).toBe(codes.length);
    for (const r of rows) expect(r.code !== undefined, r.id).toBe(r.kind === "code");
  });

  it("only the member offer has birthday; only buy X get Y has quantities", () => {
    for (const r of rows) {
      expect(r.birthday === true, r.id).toBe(r.kind === "member");
      expect(r.buyQty !== undefined || r.getQty !== undefined, r.id).toBe(r.kind === "buy-x-get-y");
    }
  });

  it("every style code points at a seeded style", () => {
    const known = new Set(styles.map((s) => s.code));
    for (const r of rows) for (const c of r.styleCodes) expect(known.has(c), `${r.id}: ${c}`).toBe(true);
  });
});

// S5.8 edges: the tech-pack seed is valid, points at real styles/materials/colours, and keeps one approved per style (AC 5).
import { TechPackSchema, validateContent } from "@enzi/domain/production/tech-pack";

import seed from "./making/tech-packs.json";
import materials from "./materials.json";
import styles from "./stock/styles.json";

const packs = seed.map((t) => TechPackSchema.parse({ ...t, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" }));

describe("tech-pack seed (AC 5)", () => {
  it("has the four named packs with the agreed statuses", () => {
    expect(Object.fromEntries(packs.map((p) => [p.id, p.status]))).toEqual({
      "tp-pace-tee-v1": "approved",
      "tp-pace-tee-v2": "draft",
      "tp-flex-jogger-v1": "approved",
      "tp-shift-hoodie-v1": "in-review",
    });
  });

  it("ids and numbers are unique", () => {
    expect(new Set(packs.map((p) => p.id)).size).toBe(packs.length);
    expect(new Set(packs.map((p) => p.number)).size).toBe(packs.length);
  });

  it("versions are unique per style and run 1..n without gaps", () => {
    const byStyle = new Map<string, number[]>();
    for (const p of packs) byStyle.set(p.styleId, [...(byStyle.get(p.styleId) ?? []), p.version]);
    for (const [style, vs] of byStyle) expect([...vs].sort((a, b) => a - b), style).toEqual(vs.map((_, i) => i + 1));
  });

  it("each style has at most one approved and at most one open (draft or in review) pack", () => {
    for (const styleId of new Set(packs.map((p) => p.styleId))) {
      const mine = packs.filter((p) => p.styleId === styleId);
      expect(mine.filter((p) => p.status === "approved").length, styleId).toBeLessThanOrEqual(1);
      expect(mine.filter((p) => p.status === "draft" || p.status === "in-review").length, styleId).toBeLessThanOrEqual(1);
    }
  });

  it("an open version is newer than the approved one", () => {
    for (const open of packs.filter((p) => p.status === "draft" || p.status === "in-review")) {
      const approved = packs.find((p) => p.styleId === open.styleId && p.status === "approved");
      if (approved) expect(open.version).toBeGreaterThan(approved.version);
    }
  });

  it("styles, materials and colour codes all exist; units match the material", () => {
    for (const p of packs) {
      const style = styles.find((s) => s.id === p.styleId);
      expect(style, p.id).toBeDefined();
      for (const b of p.bom) {
        const m = materials.find((x) => x.id === b.materialId);
        expect(m, `${p.id} ${b.materialId}`).toBeDefined();
        expect(b.uom, `${p.id} ${b.materialId}`).toBe(m?.uom);
        if (b.colourCode) expect(style?.colours.map((c) => c.code), `${p.id} ${b.colourCode}`).toContain(b.colourCode);
      }
    }
  });

  it("every pack passes the domain content rules", () => {
    for (const p of packs) expect(validateContent(p), p.id).toBeNull();
  });

  it("has at least one colour-specific and at least one all-colour BOM line", () => {
    const lines = packs.flatMap((p) => p.bom);
    expect(lines.some((b) => b.colourCode)).toBe(true);
    expect(lines.some((b) => !b.colourCode)).toBe(true);
  });

  it("every pack has a history entry", () => {
    for (const p of packs) expect(p.history.length, p.id).toBeGreaterThan(0);
  });
});

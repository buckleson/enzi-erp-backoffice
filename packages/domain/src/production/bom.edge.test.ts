import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MaterialSchema } from "../masters";
import {
  BomLineSchema,
  MAX_BOM_LEVELS,
  bomLinesProblem,
  bomTreeProblem,
  explodeBom,
  semiFinishedProblems,
  type BomLine,
} from "./bom";
import * as techPack from "./tech-pack";

type M = Parameters<typeof explodeBom>[2][number];
const mat = (id: string, kind: M["kind"], bom?: BomLine[], name = id): M =>
  bom === undefined ? { id, kind, name } : { id, kind, name, bom };
const line = (materialId: string, qtyPerGarment: number, extra: Partial<BomLine> = {}): BomLine => ({
  materialId,
  qtyPerGarment,
  uom: "m",
  ...extra,
});
const qtyOf = (r: ReturnType<typeof explodeBom>, id: string) => r.lines.find((l) => l.materialId === id)?.qty;
const ids = (r: ReturnType<typeof explodeBom>) => r.lines.map((l) => l.materialId);

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

/** s1 → s2 → … → sn → leaf; each line qty 1. */
const chain = (n: number, leaf = "leaf"): M[] => {
  const ms: M[] = [];
  for (let i = 1; i <= n; i++)
    ms.push(mat(`s${i}`, "semi-finished", [line(i === n ? leaf : `s${i + 1}`, 1)], `Semi ${i}`));
  return ms;
};

describe("explode maths (R2, R3, D1)", () => {
  it("shrinkage compounds over 3 levels", () => {
    const ms = [
      mat("A", "semi-finished", [line("B", 3, { shrinkagePct: 20 })]),
      mat("B", "semi-finished", [line("C", 0.5, { shrinkagePct: 5 })]),
      mat("C", "fabric"),
    ];
    // 2 × 1.1 × 3 × 1.2 × 0.5 × 1.05 = 4.158
    const r = explodeBom([line("A", 2, { shrinkagePct: 10 })], undefined, ms);
    expect(r.problem).toBeNull();
    expect(r.lines).toEqual([{ materialId: "C", uom: "m", qty: 4.158 }]);
  });

  it("pieces scale linearly", () => {
    const ms = [mat("A", "semi-finished", [line("C", 0.5, { shrinkagePct: 5 })]), mat("C", "fabric")];
    const bom = [line("A", 2, { shrinkagePct: 10 })];
    expect(qtyOf(explodeBom(bom, undefined, ms, 1), "C")).toBe(1.155);
    expect(qtyOf(explodeBom(bom, undefined, ms, 10), "C")).toBe(11.55);
    expect(qtyOf(explodeBom(bom, undefined, ms, 1000), "C")).toBe(1155);
  });

  it("rounds to 3 dp only at the end: 1/3 parent × 3 child is exactly 1", () => {
    const ms = [mat("P", "semi-finished", [line("C", 3)]), mat("C", "fabric")];
    expect(qtyOf(explodeBom([line("P", 1 / 3)], undefined, ms), "C")).toBe(1);
  });

  it("rounds the sum, not each line (3 × 0.0006 = 0.002, not 0.003)", () => {
    const ms = [
      mat("P", "semi-finished", [line("x", 0.0006)]),
      mat("Q", "semi-finished", [line("x", 0.0006)]),
    ];
    const r = explodeBom([line("x", 0.0006), line("P", 1), line("Q", 1)], undefined, ms);
    expect(r.lines).toEqual([{ materialId: "x", uom: "m", qty: 0.002 }]);
  });

  it("three 1/3 lines sum to 1", () => {
    const ms = [mat("P", "semi-finished", [line("x", 1 / 3)]), mat("Q", "semi-finished", [line("x", 1 / 3)])];
    expect(qtyOf(explodeBom([line("x", 1 / 3), line("P", 1), line("Q", 1)], undefined, ms), "x")).toBe(1);
  });

  it("a tiny quantity rounds to 0, never -0", () => {
    const r = explodeBom([line("x", 0.0001)], undefined, []);
    expect(Object.is(qtyOf(r, "x"), 0)).toBe(true);
  });

  it("pieces 0 gives positive zeros through levels", () => {
    const ms = [mat("P", "semi-finished", [line("x", 2, { shrinkagePct: 5 })])];
    const r = explodeBom([line("P", 1), line("y", 3)], undefined, ms, 0);
    expect(r.lines.map((l) => Object.is(l.qty, 0))).toEqual([true, true]);
  });

  it("sums a material found at two levels and under two branches once, in first-appearance order", () => {
    const ms = [
      mat("P", "semi-finished", [line("z", 1), line("x", 2)]),
      mat("Q", "semi-finished", [line("x", 3), line("w", 1)]),
    ];
    const r = explodeBom([line("y", 1), line("P", 1), line("x", 0.5), line("Q", 2)], undefined, ms);
    expect(r.problem).toBeNull();
    expect(ids(r)).toEqual(["y", "z", "x", "w"]);
    expect(qtyOf(r, "x")).toBe(2 + 0.5 + 6);
    expect(qtyOf(r, "w")).toBe(2);
  });

  it("the uom comes from the first line of the material", () => {
    const ms = [mat("P", "semi-finished", [line("x", 1, { uom: "kg" })])];
    const r = explodeBom([line("P", 1), line("x", 1, { uom: "m" })], undefined, ms);
    expect(r.lines).toEqual([{ materialId: "x", uom: "kg", qty: 2 }]);
  });

  it("filters colour at every level", () => {
    const ms = [
      mat("P", "semi-finished", [line("Q", 1), line("p-red", 1, { colourCode: "red" }), line("p-blue", 1, { colourCode: "blue" })]),
      mat("Q", "semi-finished", [line("q-red", 1, { colourCode: "red" }), line("q-blue", 1, { colourCode: "blue" }), line("q-all", 1)]),
    ];
    const bom = [line("P", 1), line("t-red", 1, { colourCode: "red" })];
    expect(ids(explodeBom(bom, "red", ms))).toEqual(["q-red", "q-all", "p-red", "t-red"]);
    expect(ids(explodeBom(bom, "blue", ms))).toEqual(["q-blue", "q-all", "p-blue"]);
  });

  it("with no colour only uncoloured lines apply at every level", () => {
    const ms = [
      mat("P", "semi-finished", [line("Q", 1), line("p-red", 1, { colourCode: "red" })]),
      mat("Q", "semi-finished", [line("q-red", 1, { colourCode: "red" }), line("q-all", 1)]),
    ];
    const r = explodeBom([line("P", 1), line("t-red", 1, { colourCode: "red" })], undefined, ms);
    expect(ids(r)).toEqual(["q-all"]);
    expect(r.problem).toBeNull();
  });

  it("a coloured semi-finished line for another colour is skipped with its whole subtree", () => {
    const ms = [
      mat("P", "semi-finished", [line("deep", 1), line("P", 1)]), // its own subtree even holds a cycle
      mat("E", "semi-finished", []), // and an empty one
    ];
    const bom = [line("P", 1, { colourCode: "red" }), line("E", 1, { colourCode: "red" }), line("ok", 1)];
    const r = explodeBom(bom, "blue", ms);
    expect(ids(r)).toEqual(["ok"]);
    expect(r.problem).toBeNull();
    // bomTreeProblem walks every colour, so it still sees the cycle.
    expect(bomTreeProblem(bom, ms, { startLevel: 1 })).toBe("P is made from itself (P → P).");
  });
});

describe("tree rules (R4, D2)", () => {
  it("self-cycle from a tech pack line", () => {
    const a = mat("A", "semi-finished", [line("A", 1)], "Collar");
    expect(bomTreeProblem([line("A", 1)], [a], { startLevel: 1 })).toBe("Collar is made from itself (Collar → Collar).");
    const r = explodeBom([line("A", 1), line("x", 1)], undefined, [a]);
    expect(r.problem).toBe("Collar is made from itself (Collar → Collar).");
    expect(ids(r)).toEqual(["x"]);
  });

  it("a 3-node cycle names the whole path", () => {
    const all = [
      mat("A", "semi-finished", [line("B", 1)], "Panel"),
      mat("B", "semi-finished", [line("C", 1)], "Print"),
      mat("C", "semi-finished", [line("A", 1)], "Ink mix"),
    ];
    const text = "Panel is made from itself (Panel → Print → Ink mix → Panel).";
    expect(semiFinishedProblems(all[0]!, all)).toBe(text);
    expect(bomTreeProblem([line("A", 1)], all, { startLevel: 1 })).toBe(text);
    expect(explodeBom([line("A", 1)], undefined, all).problem).toBe(text);
  });

  it("a cycle entered from above names only the loop", () => {
    const all = [
      mat("X", "semi-finished", [line("A", 1)], "Body"),
      mat("A", "semi-finished", [line("B", 1)], "Panel"),
      mat("B", "semi-finished", [line("A", 1)], "Print"),
    ];
    expect(bomTreeProblem([line("X", 1)], all, { startLevel: 1 })).toBe(
      "Panel is made from itself (Panel → Print → Panel).",
    );
  });

  it("a diamond is not a cycle", () => {
    const all = [
      mat("A", "semi-finished", [line("B", 1), line("C", 2)]),
      mat("B", "semi-finished", [line("D", 1)]),
      mat("C", "semi-finished", [line("D", 1)]),
      mat("D", "semi-finished", [line("leaf", 1)]),
    ];
    expect(semiFinishedProblems(all[0]!, all)).toBeNull();
    expect(bomTreeProblem([line("A", 1)], all, { startLevel: 1 })).toBeNull();
    const r = explodeBom([line("A", 1)], undefined, all);
    expect(r).toEqual({ lines: [{ materialId: "leaf", uom: "m", qty: 3 }], problem: null });
  });

  it("the cap is 6", () => {
    expect(MAX_BOM_LEVELS).toBe(6);
  });

  it("depth exactly at the cap is accepted, one deeper refused naming the deep material", () => {
    // tech pack line s1 = level 1; chain(5) puts "leaf" at level 6.
    expect(bomTreeProblem([line("s1", 1)], chain(5), { startLevel: 1 })).toBeNull();
    expect(explodeBom([line("s1", 1)], undefined, chain(5))).toEqual({
      lines: [{ materialId: "leaf", uom: "m", qty: 1 }],
      problem: null,
    });
    const deep = [...chain(6, "fab"), mat("fab", "fabric", undefined, "Jersey")];
    const text = "The materials list is more than 6 levels deep at Jersey.";
    expect(bomTreeProblem([line("s1", 1)], deep, { startLevel: 1 })).toBe(text);
    expect(explodeBom([line("s1", 1)], undefined, deep)).toEqual({ lines: [], problem: text });
  });

  it("a semi-finished item at level 6 whose child is at level 7 is refused at the child", () => {
    // chain(6): s6 sits at level 6 and its line ("leaf") at level 7.
    expect(bomTreeProblem([line("s1", 1)], chain(6), { startLevel: 1 })).toBe(
      "The materials list is more than 6 levels deep at leaf.",
    );
  });

  it("semiFinishedProblems counts its own lines as level 2", () => {
    // s1's own lines start at level 2: chain(5) leaf at level 6, chain(6) leaf at level 7.
    expect(semiFinishedProblems(chain(5)[0]!, chain(5))).toBeNull();
    const c6 = chain(6);
    expect(semiFinishedProblems(c6[0]!, c6)).toBe("The materials list is more than 6 levels deep at leaf.");
  });

  it("a problem in one branch skips only that branch", () => {
    const all = [
      mat("bad", "semi-finished", [line("x", 1), line("loop", 1)]),
      mat("loop", "semi-finished", [line("bad", 1)], "Loop"),
      mat("good", "semi-finished", [line("y", 2)]),
    ];
    const r = explodeBom([line("bad", 1), line("good", 1), line("z", 1)], undefined, all);
    expect(r.problem).toBe("bad is made from itself (bad → Loop → bad).");
    // x is reached before the loop line, so it stays; the looping line alone is skipped.
    expect(r.lines).toEqual([
      { materialId: "x", uom: "m", qty: 1 },
      { materialId: "y", uom: "m", qty: 2 },
      { materialId: "z", uom: "m", qty: 1 },
    ]);
  });

  it("the first problem is named when two branches are bad", () => {
    const all = [mat("E1", "semi-finished", [], "First"), mat("E2", "semi-finished", [], "Second")];
    const r = explodeBom([line("E1", 1), line("E2", 1), line("k", 1)], undefined, all);
    expect(r.problem).toBe("First has no materials list yet.");
    expect(ids(r)).toEqual(["k"]);
  });

  it("a semi-finished item with an empty or absent bom", () => {
    const empty = mat("E", "semi-finished", [], "Cuff");
    const none = mat("N", "semi-finished", undefined, "Collar");
    expect(semiFinishedProblems(empty, [empty])).toBe("Cuff has no materials list yet.");
    expect(semiFinishedProblems(none, [none])).toBe("Collar has no materials list yet.");
    expect(bomTreeProblem([line("E", 1)], [empty], { startLevel: 1 })).toBe("Cuff has no materials list yet.");
    expect(explodeBom([line("N", 1)], undefined, [none])).toEqual({
      lines: [],
      problem: "Collar has no materials list yet.",
    });
  });

  it("a non-semi-finished material with bom [] is refused", () => {
    const fab = mat("F", "fabric", []);
    const text = "Only semi-finished items have their own materials list.";
    expect(semiFinishedProblems(fab, [fab])).toBe(text);
    expect(bomTreeProblem([line("F", 1)], [fab], { startLevel: 1 })).toBe(text);
    expect(explodeBom([line("F", 1), line("k", 1)], undefined, [fab])).toEqual({
      lines: [{ materialId: "k", uom: "m", qty: 1 }],
      problem: text,
    });
  });

  it("a non-semi-finished material without a bom is fine", () => {
    const g = mat("G", "garment");
    expect(semiFinishedProblems(g, [g])).toBeNull();
    expect(bomTreeProblem([line("G", 1)], [g], { startLevel: 1 })).toBeNull();
  });

  it("an unknown id is a leaf and its id is used as the name", () => {
    expect(explodeBom([line("ghost", 2)], undefined, [])).toEqual({
      lines: [{ materialId: "ghost", uom: "m", qty: 2 }],
      problem: null,
    });
    // Too deep at an unknown id: the message names the id.
    expect(bomTreeProblem([line("s1", 1)], chain(6, "ghost-7"), { startLevel: 1 })).toBe(
      "The materials list is more than 6 levels deep at ghost-7.",
    );
    // A cycle through an unknown selfId uses the id.
    expect(bomTreeProblem([line("me", 1)], [], { selfId: "me", startLevel: 2 })).toBe(
      "me is made from itself (me → me).",
    );
  });

  it("semiFinishedProblems: tree problem first, then the line sentence", () => {
    const sf = mat("S", "semi-finished", [line("x", 0)]);
    expect(semiFinishedProblems(sf, [sf])).toBe("Each material needs a quantity above 0.");
    const both = mat("S", "semi-finished", [line("S", 0)]);
    expect(semiFinishedProblems(both, [both])).toBe("S is made from itself (S → S).");
    const ok = mat("S", "semi-finished", [line("x", 1, { shrinkagePct: 99.999 })]);
    expect(semiFinishedProblems(ok, [ok])).toBeNull();
  });
});

describe("input checks (R2, AC 1)", () => {
  const SHRINK = "Shrinkage must be 0 or more and below 100 %.";
  it.each([NaN, Infinity, -Infinity, -0.001, 100, 100.0001])("bomLinesProblem refuses shrinkage %s", (s) => {
    expect(bomLinesProblem([line("a", 1, { shrinkagePct: s })])).toBe(SHRINK);
  });
  it.each([0, -0, 0.001, 50, 99.999])("bomLinesProblem accepts shrinkage %s", (s) => {
    expect(bomLinesProblem([line("a", 1, { shrinkagePct: s })])).toBeNull();
  });
  it("absent shrinkage equals 0, also when exploded", () => {
    expect(bomLinesProblem([line("a", 1)])).toBeNull();
    const ms = [mat("P", "semi-finished", [line("x", 1.5)])];
    expect(explodeBom([line("P", 2)], undefined, ms)).toEqual(
      explodeBom([line("P", 2, { shrinkagePct: 0 })], undefined, [mat("P", "semi-finished", [line("x", 1.5, { shrinkagePct: 0 })])]),
    );
  });
  it("an empty list has no problem", () => {
    expect(bomLinesProblem([])).toBeNull();
  });
  it("schema: 99.999 ok, 100 and -0.001 refused, NaN refused", () => {
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: 99.999 })).success).toBe(true);
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: 100 })).success).toBe(false);
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: -0.001 })).success).toBe(false);
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: NaN })).success).toBe(false);
  });
  it("schema accepts an old line with no shrinkagePct and keeps it absent", () => {
    const old = { materialId: "a", qtyPerGarment: 1, uom: "m", colourCode: "red" };
    const r = BomLineSchema.safeParse(old);
    expect(r.success).toBe(true);
    expect(r.success && "shrinkagePct" in r.data).toBe(false);
  });

  describe("validateContent keeps its sentences and order", () => {
    const pom = { code: "A", name: "Chest", tolerance: 1, values: {} } as unknown as techPack.Pom;
    const vc = (bom: BomLine[], extra: { poms?: techPack.Pom[]; cmtRate?: number } = {}) =>
      techPack.validateContent({ poms: extra.poms ?? [], bom, cmtRate: extra.cmtRate ?? 10 });

    it("quantity is checked before the colour mix and the duplicate", () => {
      expect(vc([line("a", 1), line("a", 0)])).toBe("Each material needs a quantity above 0.");
      expect(vc([line("a", Infinity)])).toBe("Each material needs a quantity above 0.");
      expect(vc([line("a", NaN)])).toBe("Each material needs a quantity above 0.");
    });
    it("colour mix is checked before the duplicate", () => {
      expect(vc([line("a", 1), line("a", 1, { colourCode: "x" })])).toBe(
        "A material cannot be both for every colour and for one colour; make all its lines colour-specific or none.",
      );
      expect(vc([line("a", 1, { colourCode: "x" }), line("a", 1)])).toMatch(/^A material cannot be both/);
    });
    it("duplicate for the same colour", () => {
      expect(vc([line("a", 1, { colourCode: "x" }), line("a", 1, { colourCode: "x" })])).toBe(
        "A material is listed twice in the materials list for the same colour.",
      );
      expect(vc([line("a", 1, { colourCode: "x" }), line("a", 1, { colourCode: "y" })])).toBeNull();
    });
    it("shrinkage is checked per line, after quantity", () => {
      expect(vc([line("a", 0, { shrinkagePct: 100 })])).toBe("Each material needs a quantity above 0.");
      expect(vc([line("a", 1, { shrinkagePct: 100 })])).toBe(SHRINK);
    });
    it("POMs come before the BOM, the BOM before the CMT rate", () => {
      expect(vc([line("a", 0)], { poms: [{ ...pom, code: "" } as techPack.Pom] })).toBe(
        "Every measurement needs a code and a name.",
      );
      expect(vc([line("a", 0)], { poms: [pom], cmtRate: -1 })).toBe("Each material needs a quantity above 0.");
      expect(vc([line("a", 1)], { cmtRate: -1 })).toBe("The cut-make-trim rate must be 0 or more.");
      expect(vc([line("a", 1, { shrinkagePct: 5 })], { poms: [pom] })).toBeNull();
    });
  });
});

describe("material schema (R1, AC 2)", () => {
  const stamp = { id: "m1", createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" };
  const base = { ...stamp, code: "SF-1", name: "Printed panel", uom: "pcs" };
  it("a semi-finished material with lines parses", () => {
    expect(MaterialSchema.safeParse({ ...base, kind: "semi-finished", bom: [line("ink", 0.02, { shrinkagePct: 10 })] }).success).toBe(true);
  });
  it("an old material with no bom parses", () => {
    expect(MaterialSchema.safeParse({ ...base, kind: "fabric" }).success).toBe(true);
  });
  it("a bad bom line is refused by the schema", () => {
    expect(MaterialSchema.safeParse({ ...base, kind: "semi-finished", bom: [line("ink", 1, { shrinkagePct: 100 })] }).success).toBe(false);
    expect(MaterialSchema.safeParse({ ...base, kind: "semi-finished", bom: [line("", 1)] }).success).toBe(false);
  });
  it("has no refine: kind rules are not in the schema and .omit still works", () => {
    expect(MaterialSchema.safeParse({ ...base, kind: "fabric", bom: [] }).success).toBe(true);
    expect(typeof MaterialSchema.omit).toBe("function");
    expect(MaterialSchema.omit({ bom: true }).safeParse({ ...base, kind: "semi-finished" }).success).toBe(true);
  });
});

describe("imports (ADR-070)", () => {
  it("tech-pack.ts still exports BomLineSchema (same object)", () => {
    expect(techPack.BomLineSchema).toBe(BomLineSchema);
    const typed: techPack.BomLine = line("a", 1, { shrinkagePct: 1 });
    expect(techPack.BomLineSchema.parse(typed)).toEqual(typed);
  });
  it("bom.ts imports only zod and types from masters, never tech-pack", () => {
    const src = readFileSync(new URL("./bom.ts", import.meta.url), "utf8");
    const imports = src.split("\n").filter((l) => /^\s*import\b|\bfrom\s+["']/.test(l));
    expect(imports).toEqual(['import { z } from "zod";', 'import type { Material } from "../masters";']);
    expect(src).not.toMatch(/tech-pack/);
  });
  it("masters.ts imports bom, not tech-pack", () => {
    const src = readFileSync(new URL("../masters.ts", import.meta.url), "utf8");
    expect(src).toMatch(/from "\.\/production\/bom"/);
    expect(src).not.toMatch(/tech-pack/);
  });
});

describe("purity", () => {
  it("does not mutate deep-frozen inputs", () => {
    const ms = deepFreeze([
      mat("P", "semi-finished", [line("x", 1 / 3, { shrinkagePct: 5 }), line("Q", 2, { colourCode: "red" })]),
      mat("Q", "semi-finished", [line("x", 1), line("y", 2, { colourCode: "red" })]),
      mat("E", "semi-finished", []),
    ]);
    const bom = deepFreeze([line("P", 2, { shrinkagePct: 10 }), line("x", 1), line("E", 1)]);
    const before = JSON.stringify([ms, bom]);
    const a = explodeBom(bom, "red", ms, 7);
    const b = explodeBom(bom, "red", ms, 7);
    expect(a).toEqual(b);
    expect(a.problem).toBe("E has no materials list yet.");
    expect(bomTreeProblem(bom, ms, { startLevel: 1 })).toBe("E has no materials list yet.");
    expect(semiFinishedProblems(ms[0]!, ms)).toBeNull();
    expect(bomLinesProblem(bom)).toBeNull();
    expect(JSON.stringify([ms, bom])).toBe(before);
  });
  it("returned lines are fresh objects (changing them does not leak into the next call)", () => {
    const bom = deepFreeze([line("x", 1)]);
    const r1 = explodeBom(bom, undefined, []);
    r1.lines[0]!.qty = 99;
    expect(explodeBom(bom, undefined, [])).toEqual({ lines: [{ materialId: "x", uom: "m", qty: 1 }], problem: null });
  });
});

import { describe, expect, it } from "vitest";

import { MATERIAL_KINDS } from "../masters";
import {
  BomLineSchema,
  bomLinesProblem,
  bomTreeProblem,
  explodeBom,
  semiFinishedProblems,
  type BomLine,
} from "./bom";
import { BomLineSchema as ReExported } from "./tech-pack";

type M = Parameters<typeof explodeBom>[2][number];
const mat = (id: string, kind: M["kind"], bom?: BomLine[], name = id): M => ({ id, kind, name, bom });
const line = (materialId: string, qtyPerGarment: number, extra: Partial<BomLine> = {}): BomLine => ({
  materialId,
  qtyPerGarment,
  uom: "m",
  ...extra,
});

const hoodie: M[] = [
  mat("panel", "semi-finished", [
    line("try-bone", 0.12, { colourCode: "bone", shrinkagePct: 4 }),
    line("try-ember", 0.12, { colourCode: "ember", shrinkagePct: 4 }),
    line("ink", 0.02, { shrinkagePct: 10 }),
  ]),
  mat("try-bone", "fabric"),
  mat("try-ember", "fabric"),
  mat("ink", "trim"),
];
const hoodieBom = [
  line("try-bone", 0.62, { colourCode: "bone" }),
  line("panel", 1, { shrinkagePct: 2 }),
  line("rib", 0.08),
  line("drw", 1),
  line("lbl", 1),
];
const qtyOf = (r: ReturnType<typeof explodeBom>, id: string) => r.lines.find((l) => l.materialId === id)?.qty;

describe("schema and kinds", () => {
  it("adds semi-finished and re-exports the line schema", () => {
    expect(MATERIAL_KINDS).toContain("semi-finished");
    expect(ReExported).toBe(BomLineSchema);
  });
  it("shrinkage is 0 up to below 100", () => {
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: 0 })).success).toBe(true);
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: 100 })).success).toBe(false);
    expect(BomLineSchema.safeParse(line("a", 1, { shrinkagePct: -1 })).success).toBe(false);
  });
});

describe("bomLinesProblem", () => {
  it.each([NaN, Infinity, -1, 100])("refuses shrinkage %s", (s) => {
    expect(bomLinesProblem([line("a", 1, { shrinkagePct: s })])).toBe("Shrinkage must be 0 or more and below 100 %.");
  });
  it("keeps the existing sentences", () => {
    expect(bomLinesProblem([line("a", 0)])).toBe("Each material needs a quantity above 0.");
    expect(bomLinesProblem([line("a", 1), line("a", 1)])).toBe(
      "A material is listed twice in the materials list for the same colour.",
    );
    expect(bomLinesProblem([line("a", 1), line("a", 1, { colourCode: "x" })])).toMatch(/both for every colour/);
    expect(bomLinesProblem([line("a", 1, { shrinkagePct: 5 })])).toBeNull();
  });
});

describe("explodeBom", () => {
  it("pinned bone example", () => {
    const r = explodeBom(hoodieBom, "bone", hoodie);
    expect(r.problem).toBeNull();
    expect(r.lines.map((l) => l.materialId)).toEqual(["try-bone", "ink", "rib", "drw", "lbl"]);
    expect(qtyOf(r, "try-bone")).toBe(0.747);
    expect(qtyOf(r, "rib")).toBe(0.08);
    expect(qtyOf(r, "drw")).toBe(1);
    expect(qtyOf(r, "ink")).toBe(0.022);
  });
  it("ember colour", () => {
    expect(qtyOf(explodeBom(hoodieBom, "ember", hoodie), "try-ember")).toBe(0.127);
  });
  it("pieces multiplies before rounding", () => {
    const r = explodeBom(hoodieBom, "bone", hoodie, 100);
    expect(qtyOf(r, "try-bone")).toBe(74.73);
    expect(qtyOf(r, "ink")).toBe(2.244);
  });
  it("pieces 0 gives zeros, never -0", () => {
    const r = explodeBom(hoodieBom, "bone", hoodie, 0);
    expect(r.lines.every((l) => Object.is(l.qty, 0))).toBe(true);
  });
  it("no colour keeps only uncoloured lines at every level", () => {
    const r = explodeBom(hoodieBom, undefined, hoodie);
    expect(r.lines.map((l) => l.materialId)).toEqual(["ink", "rib", "drw", "lbl"]);
  });
  it("absent and 0 shrinkage are equal", () => {
    const a = explodeBom([line("a", 2)], undefined, []);
    const b = explodeBom([line("a", 2, { shrinkagePct: 0 })], undefined, []);
    expect(a).toEqual(b);
  });
  it("unknown ids and garments are leaves", () => {
    const r = explodeBom([line("ghost", 1), line("g", 2)], undefined, [mat("g", "garment")]);
    expect(r.lines.map((l) => l.materialId)).toEqual(["ghost", "g"]);
    expect(r.problem).toBeNull();
  });
  it("skips a branch with a problem and names it", () => {
    const r = explodeBom([line("empty", 1), line("a", 1)], undefined, [mat("empty", "semi-finished", [])]);
    expect(r.problem).toBe("empty has no materials list yet.");
    expect(r.lines.map((l) => l.materialId)).toEqual(["a"]);
  });
});

describe("tree rules", () => {
  it("self reference", () => {
    const a = mat("A", "semi-finished", [line("A", 1)]);
    expect(semiFinishedProblems(a, [a])).toBe("A is made from itself (A → A).");
  });
  it("A to B to A shows its path", () => {
    const a = mat("A", "semi-finished", [line("B", 1)], "Panel");
    const b = mat("B", "semi-finished", [line("A", 1)], "Sleeve");
    const all = [a, b];
    expect(semiFinishedProblems(a, all)).toBe("Panel is made from itself (Panel → Sleeve → Panel).");
    expect(bomTreeProblem([line("A", 1)], all, { startLevel: 1 })).toBe(
      "Panel is made from itself (Panel → Sleeve → Panel).",
    );
    expect(explodeBom([line("A", 1)], undefined, all).problem).toMatch(/made from itself/);
  });
  const chain = (n: number) => {
    const ms: M[] = [];
    for (let i = 1; i <= n; i++) ms.push(mat(`s${i}`, "semi-finished", [line(i === n ? "leaf" : `s${i + 1}`, 1)]));
    return ms;
  };
  it("depth 7 refused, depth 6 accepted", () => {
    // tech-pack line s1 is level 1; s5's line is level 6.
    expect(bomTreeProblem([line("s1", 1)], chain(5), { startLevel: 1 })).toBeNull();
    expect(bomTreeProblem([line("s1", 1)], chain(6), { startLevel: 1 })).toBe(
      "The materials list is more than 6 levels deep at leaf.",
    );
    expect(explodeBom([line("s1", 1)], undefined, chain(6)).problem).toMatch(/more than 6 levels/);
    expect(explodeBom([line("s1", 1)], undefined, chain(5)).problem).toBeNull();
  });
  it("semi-finished without lines", () => {
    expect(semiFinishedProblems(mat("x", "semi-finished", undefined, "Collar"), [])).toBe(
      "Collar has no materials list yet.",
    );
  });
  it("only semi-finished items carry a bom", () => {
    const t = mat("t", "trim", [line("a", 1)]);
    expect(semiFinishedProblems(t, [t])).toBe("Only semi-finished items have their own materials list.");
    expect(bomTreeProblem([line("t", 1)], [t], { startLevel: 1 })).toBe(
      "Only semi-finished items have their own materials list.",
    );
  });
  it("falls back to the line sentence, else null", () => {
    expect(semiFinishedProblems(mat("x", "semi-finished", [line("a", 0)]), [])).toBe(
      "Each material needs a quantity above 0.",
    );
    expect(semiFinishedProblems(hoodie[0]!, hoodie)).toBeNull();
  });
  it("tree walk ignores colour", () => {
    const bad = mat("e", "semi-finished", []);
    expect(bomTreeProblem([line("e", 1, { colourCode: "zzz" })], [bad], { startLevel: 1 })).toBe(
      "e has no materials list yet.",
    );
  });
});

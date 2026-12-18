import { describe, expect, it } from "vitest";
import {
  STANDARD_STAGES,
  isStandard,
  stageLabel,
  stageListProblems,
  stagesOf,
  styleStageLists,
  styleStageProblems,
  type StageDef,
} from "./stages";
import { StyleFieldsSchema } from "../product/style";

const s = (name: string, minutes?: number): StageDef => ({ name, mode: "in-house", ...(minutes === undefined ? {} : { minutes }) });

describe("stages", () => {
  it("Standard is cut, stitch, finish, pack, in-house", () => {
    expect(STANDARD_STAGES.map((x) => x.name)).toEqual(["cut", "stitch", "finish", "pack"]);
    expect(STANDARD_STAGES.every((x) => x.mode === "in-house")).toBe(true);
    expect(stageListProblems(STANDARD_STAGES)).toEqual([]);
  });
  it("labels, defaults and isStandard", () => {
    expect(stageLabel("embroidery")).toBe("Embroidery");
    expect(stagesOf({})).toBe(STANDARD_STAGES);
    expect(stagesOf({ stages: [s("a")] })).toEqual([s("a")]);
    expect(isStandard(STANDARD_STAGES)).toBe(true);
    expect(isStandard([s("cut"), s("stitch"), s("finish")])).toBe(false);
    expect(isStandard([s("cut", 5), s("stitch"), s("finish"), s("pack")])).toBe(false);
  });
  it("problem sentences", () => {
    expect(stageListProblems([])).toEqual(["Add at least one stage."]);
    expect(stageListProblems(Array.from({ length: 11 }, (_, i) => s(`s${i}`)))).toEqual(["A stage list can have at most 10 stages."]);
    expect(stageListProblems(Array.from({ length: 10 }, (_, i) => s(`s${i}`)))).toEqual([]);
    const name = "Stage names use lower-case letters, digits, spaces and hyphens, and start with a letter.";
    expect(stageListProblems([s("Cut")])).toEqual([name]);
    expect(stageListProblems([s("cut ")])).toEqual([]);
    expect(stageListProblems([s("1cut")])).toEqual([name]);
    expect(stageListProblems([s("cut"), s("cut")])).toEqual(["Cut is in the list twice."]);
    expect(stageListProblems([s("final")])).toEqual(["final is kept for the final inspection; choose another name."]);
  });
  it("minutes must be above 0 and finite", () => {
    for (const m of [0, -1, NaN, Infinity]) {
      expect(stageListProblems([s("cut", m)])).toEqual(["Standard minutes for Cut must be above 0."]);
    }
    expect(stageListProblems([s("cut", 12.5)])).toEqual([]);
  });
  it("style lists and problems", () => {
    expect(styleStageLists({})).toEqual([{ key: "standard", name: "Standard", stages: STANDARD_STAGES }]);
    expect(styleStageProblems({})).toEqual([]);
    const alt = { name: "Embroidered", stages: [s("cut"), s("embroidery"), s("pack")] };
    const lists = styleStageLists({ stages: [s("cut")], altStages: alt });
    expect(lists.map((l) => [l.key, l.name])).toEqual([
      ["standard", "Standard"],
      ["alternate", "Embroidered"],
    ]);
    expect(styleStageProblems({ altStages: alt })).toEqual([]);
    expect(styleStageProblems({ altStages: { name: "standard", stages: alt.stages } })).toEqual([
      "The alternate list needs a name other than Standard.",
    ]);
    expect(styleStageProblems({ stages: [] })).toEqual(["Add at least one stage."]);
  });
  it("style schema accepts stages and stays optional", () => {
    const base = {
      id: "st1", createdAt: "x", updatedAt: "x", code: "tee", name: "Tee", category: "tops", gender: "men", season: "ss27",
      colours: [{ code: "bone", name: "Bone", swatch: "bone" }], sizes: ["M"], mrp: 100, cost: 40, hsn: "6109", status: "active",
    };
    expect(StyleFieldsSchema.safeParse(base).success).toBe(true);
    expect(StyleFieldsSchema.safeParse({ ...base, stages: [s("cut")], altStages: { name: "A", stages: [s("cut")] } }).success).toBe(true);
    expect(StyleFieldsSchema.safeParse({ ...base, altStages: { name: "A", stages: [] } }).success).toBe(false);
    expect(StyleFieldsSchema.safeParse({ ...base, altStages: { name: "", stages: [s("cut")] } }).success).toBe(false);
  });
});

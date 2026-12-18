import { describe, expect, it } from "vitest";
import {
  STAGE_MODES,
  STANDARD_STAGES,
  StageDefSchema,
  isStandard,
  stageLabel,
  stageListProblems,
  stagesOf,
  styleStageLists,
  styleStageProblems,
  type StageDef,
} from "./stages";
import { StyleFieldsSchema, StyleSchema } from "../product/style";

const EMPTY = "Add at least one stage.";
const TOO_MANY = "A stage list can have at most 10 stages.";
const BAD_NAME = "Stage names use lower-case letters, digits, spaces and hyphens, and start with a letter.";
const FINAL = "final is kept for the final inspection; choose another name.";
const twice = (label: string) => `${label} is in the list twice.`;
const minutes = (label: string) => `Standard minutes for ${label} must be above 0.`;
const ALT_NAME = "The alternate list needs a name other than Standard.";

const s = (name: string, mins?: number, mode: StageDef["mode"] = "in-house"): StageDef => ({
  name,
  mode,
  ...(mins === undefined ? {} : { minutes: mins }),
});
const many = (n: number) => Array.from({ length: n }, (_, i) => s(`stage ${i}`));
const std = () => ["cut", "stitch", "finish", "pack"].map((n) => s(n));

const base = {
  id: "st1", createdAt: "x", updatedAt: "x", code: "tee", name: "Tee", category: "tops", gender: "men", season: "ss27",
  colours: [{ code: "bone", name: "Bone", swatch: "bone" }], sizes: ["M"], mrp: 100, cost: 40, hsn: "6109", status: "active",
};

describe("AC1 exports", () => {
  it("modes are in-house and job-work, Standard is the 4 in-house stages with no minutes", () => {
    expect([...STAGE_MODES]).toEqual(["in-house", "job-work"]);
    expect(STANDARD_STAGES).toEqual(std());
    expect(STANDARD_STAGES.every((x) => x.minutes === undefined)).toBe(true);
  });

  it("stagesOf: absent means Standard, an explicit list is returned as given", () => {
    expect(stagesOf({})).toEqual(STANDARD_STAGES);
    expect(stagesOf({ stages: undefined })).toEqual(STANDARD_STAGES);
    const list = [s("dye")];
    expect(stagesOf({ stages: list })).toBe(list);
    // An explicit empty list is not replaced by Standard (?? not ||).
    expect(stagesOf({ stages: [] })).toEqual([]);
  });

  it("STANDARD_STAGES cannot be changed through what stagesOf returns", () => {
    const snapshot = JSON.parse(JSON.stringify(STANDARD_STAGES));
    const got = stagesOf({}) as StageDef[];
    try {
      try {
        got.push(s("extra"));
      } catch {
        /* a frozen array throws: fine */
      }
      try {
        got[0].name = "hacked";
      } catch {
        /* frozen element throws: fine */
      }
      expect(STANDARD_STAGES).toEqual(snapshot);
      expect(stagesOf({})).toEqual(snapshot);
    } finally {
      // Restore so later tests in this file are not polluted if the constant is mutable.
      const mutable = STANDARD_STAGES as unknown as StageDef[];
      try {
        mutable.length = 0;
        mutable.push(...snapshot);
      } catch {
        /* frozen: nothing to restore */
      }
    }
  });

  it("styleStageLists result cannot change STANDARD_STAGES either", () => {
    const snapshot = JSON.parse(JSON.stringify(STANDARD_STAGES));
    const [standard] = styleStageLists({});
    try {
      try {
        (standard.stages as StageDef[]).pop();
      } catch {
        /* frozen */
      }
      expect(STANDARD_STAGES).toEqual(snapshot);
    } finally {
      const mutable = STANDARD_STAGES as unknown as StageDef[];
      try {
        mutable.length = 0;
        mutable.push(...snapshot);
      } catch {
        /* frozen */
      }
    }
  });
});

describe("stageLabel", () => {
  it("capitalises only the first letter of a multi-word name", () => {
    expect(stageLabel("hand work")).toBe("Hand work");
    expect(stageLabel("re-press")).toBe("Re-press");
    expect(stageLabel("cut")).toBe("Cut");
    expect(stageLabel("a")).toBe("A");
  });
  it("empty and digit-led names are left alone", () => {
    expect(stageLabel("")).toBe("");
    expect(stageLabel("2nd wash")).toBe("2nd wash");
  });
});

describe("isStandard (ruling: any minutes means not Standard)", () => {
  it("an exact copy of Standard with no minutes is Standard", () => {
    expect(isStandard(std())).toBe(true);
  });
  it("minutes on any one stage make it not Standard", () => {
    for (let i = 0; i < 4; i++) {
      const list = std();
      list[i] = s(list[i].name, 10);
      expect(isStandard(list)).toBe(false);
    }
  });
  it("a job-work stage, another order, an extra or a missing stage are not Standard", () => {
    const jw = std();
    jw[1] = s("stitch", undefined, "job-work");
    expect(isStandard(jw)).toBe(false);
    expect(isStandard([s("stitch"), s("cut"), s("finish"), s("pack")])).toBe(false);
    expect(isStandard([...std(), s("press")])).toBe(false);
    expect(isStandard(std().slice(0, 3))).toBe(false);
    expect(isStandard([])).toBe(false);
  });
  it("case differs: not Standard", () => {
    expect(isStandard([s("Cut"), s("stitch"), s("finish"), s("pack")])).toBe(false);
  });
});

describe("AC2 stageListProblems sentences, exactly as written", () => {
  it("each sentence on its own", () => {
    expect(stageListProblems([])).toEqual([EMPTY]);
    expect(stageListProblems(many(11))).toEqual([TOO_MANY]);
    expect(stageListProblems([s("Cut")])).toEqual([BAD_NAME]);
    expect(stageListProblems([s("press"), s("press")])).toEqual([twice("Press")]);
    expect(stageListProblems([s("final")])).toEqual([FINAL]);
    expect(stageListProblems([s("press", 0)])).toEqual([minutes("Press")]);
  });
  it("the twice sentence uses the label of a multi-word name", () => {
    expect(stageListProblems([s("hand work"), s("hand work")])).toEqual([twice("Hand work")]);
    expect(stageListProblems([s("hand work", -5)])).toEqual([minutes("Hand work")]);
  });
});

describe("count boundaries", () => {
  it("1 and 10 stages pass; 0 and 11 fail", () => {
    expect(stageListProblems(many(1))).toEqual([]);
    expect(stageListProblems(many(10))).toEqual([]);
    expect(stageListProblems(many(0))).toEqual([EMPTY]);
    expect(stageListProblems(many(11))).toEqual([TOO_MANY]);
  });
  it("an empty list gives only the empty sentence", () => {
    expect(stageListProblems([])).toHaveLength(1);
  });
});

describe("name rules", () => {
  it("30 characters pass, 31 fail", () => {
    const n30 = "a".repeat(30);
    const n31 = "a".repeat(31);
    expect(stageListProblems([s(n30)])).toEqual([]);
    expect(stageListProblems([s(n31)])).toEqual([BAD_NAME]);
    expect(StageDefSchema.safeParse(s(n30)).success).toBe(true);
    expect(StageDefSchema.safeParse(s(n31)).success).toBe(false);
  });
  it("a one-letter name passes", () => {
    expect(stageListProblems([s("a")])).toEqual([]);
  });
  it("hyphen, space and digits after the first letter pass", () => {
    for (const n of ["re-press", "hand work", "wash 2", "a-1 b"]) {
      expect(stageListProblems([s(n)]), n).toEqual([]);
    }
  });
  it("leading digit, leading hyphen, leading space, upper case, unicode, underscore and empty fail", () => {
    for (const n of ["1cut", "-cut", " cut", "Cut", "CUT", "café", "näh", "缝", "cut_2", "", "cut.", "cut\t"]) {
      expect(stageListProblems([s(n)]), JSON.stringify(n)).toEqual([BAD_NAME]);
      expect(StageDefSchema.safeParse(s(n)).success, JSON.stringify(n)).toBe(false);
    }
  });
  it("the domain does not trim: a trailing space passes the pattern and is a different name", () => {
    expect(stageListProblems([s("cut ")])).toEqual([]);
    expect(stageListProblems([s("cut"), s("cut ")])).toEqual([]);
  });
  it("final is refused only as the exact name, in any position", () => {
    expect(stageListProblems([s("final"), s("cut")])).toEqual([FINAL]);
    expect(stageListProblems([s("cut"), s("final")])).toEqual([FINAL]);
    expect(stageListProblems([s("cut"), s("final"), s("pack")])).toEqual([FINAL]);
    for (const n of ["finale", "final check", "pre-final", "semi final"]) {
      expect(stageListProblems([s(n)]), n).toEqual([]);
    }
    // "Final" fails the pattern, not the reserved-name rule.
    expect(stageListProblems([s("Final")])).toEqual([BAD_NAME]);
  });
});

describe("duplicates (counted on the name as given; caller trims and lower-cases)", () => {
  it("three copies give one sentence", () => {
    expect(stageListProblems([s("cut"), s("cut"), s("cut")])).toEqual([twice("Cut")]);
  });
  it("two different duplicated names give one sentence each, in first-repeat order", () => {
    expect(stageListProblems([s("pack"), s("cut"), s("cut"), s("pack")])).toEqual([twice("Cut"), twice("Pack")]);
  });
  it("same name with different mode or minutes is still a duplicate", () => {
    expect(stageListProblems([s("cut"), s("cut", 5, "job-work")])).toEqual([twice("Cut")]);
  });
  it("duplicates are not adjacent-only", () => {
    expect(stageListProblems([s("cut"), s("stitch"), s("finish"), s("cut")])).toEqual([twice("Cut")]);
  });
});

describe("minutes", () => {
  it("0, -1, -0, NaN, Infinity, -Infinity are refused", () => {
    for (const m of [0, -0, -1, NaN, Infinity, -Infinity]) {
      expect(stageListProblems([s("cut", m)]), String(m)).toEqual([minutes("Cut")]);
      expect(StageDefSchema.safeParse(s("cut", m)).success, String(m)).toBe(false);
    }
  });
  it("a tiny positive value and a whole number pass; absent is fine", () => {
    for (const m of [Number.MIN_VALUE, 0.0001, 1, 600]) {
      expect(stageListProblems([s("cut", m)]), String(m)).toEqual([]);
      expect(StageDefSchema.safeParse(s("cut", m)).success).toBe(true);
    }
    expect(stageListProblems([s("cut")])).toEqual([]);
    expect(StageDefSchema.safeParse({ name: "cut", mode: "in-house" }).success).toBe(true);
  });
  it("bad minutes on two stages give one sentence each", () => {
    expect(stageListProblems([s("cut", 0), s("pack", NaN)])).toEqual([minutes("Cut"), minutes("Pack")]);
  });
  it("bad minutes on a badly named stage report only the name problem", () => {
    expect(stageListProblems([s("Cut", 0)])).toEqual([BAD_NAME]);
  });
});

describe("several problems at once", () => {
  it("order: count, then per stage in list order (final, twice, minutes)", () => {
    const list = [...many(9), s("final", 0), s("Bad"), s("stage 0")];
    expect(stageListProblems(list)).toEqual([TOO_MANY, FINAL, minutes("Final"), BAD_NAME, twice("Stage 0")]);
  });
  it("each sentence appears once", () => {
    const list = [s("Bad"), s("Worse"), s("final"), s("final"), s("cut", 0), s("cut", 0)];
    const got = stageListProblems(list);
    expect(got).toEqual([BAD_NAME, FINAL, twice("Final"), minutes("Cut"), twice("Cut")]);
    expect(new Set(got).size).toBe(got.length);
  });
  it("a name problem first in the list comes first", () => {
    expect(stageListProblems([s("1x"), s("cut", -1)])).toEqual([BAD_NAME, minutes("Cut")]);
  });
});

describe("AC4 styleStageLists", () => {
  it("style with no fields: Standard only", () => {
    expect(styleStageLists({})).toEqual([{ key: "standard", name: "Standard", stages: STANDARD_STAGES }]);
    expect(styleStageProblems({})).toEqual([]);
  });
  it("keeps order: standard first, then alternate; stage order inside each list kept", () => {
    const def = [s("pack"), s("cut")];
    const altList = [s("z"), s("a"), s("m")];
    const lists = styleStageLists({ stages: def, altStages: { name: "Rush", stages: altList } });
    expect(lists).toEqual([
      { key: "standard", name: "Standard", stages: def },
      { key: "alternate", name: "Rush", stages: altList },
    ]);
    expect(lists[1].stages.map((x) => x.name)).toEqual(["z", "a", "m"]);
  });
  it("the default list is still keyed and named Standard even when the style sets its own stages", () => {
    const [first] = styleStageLists({ stages: [s("dye")] });
    expect(first.key).toBe("standard");
    expect(first.name).toBe("Standard");
    expect(first.stages).toEqual([s("dye")]);
  });
});

describe("AC5 styleStageProblems and the alternate list", () => {
  it("alternate named Standard in any case, or padded, is refused", () => {
    for (const name of ["Standard", "standard", "STANDARD", "sTaNdArD", "  Standard  "]) {
      expect(styleStageProblems({ altStages: { name, stages: [s("cut")] } }), name).toEqual([ALT_NAME]);
    }
  });
  it("names close to Standard pass", () => {
    for (const name of ["Standard 2", "Standards", "Non-standard"]) {
      expect(styleStageProblems({ altStages: { name, stages: [s("cut")] } }), name).toEqual([]);
    }
  });
  it("alternate with no stages: empty-list sentence", () => {
    expect(styleStageProblems({ altStages: { name: "Rush", stages: [] } })).toEqual([EMPTY]);
  });
  it("same problem in both lists appears once; list problems come before the name problem", () => {
    const bad = [s("final")];
    expect(styleStageProblems({ stages: bad, altStages: { name: "standard", stages: bad } })).toEqual([FINAL, ALT_NAME]);
    expect(styleStageProblems({ stages: [], altStages: { name: "Rush", stages: [] } })).toEqual([EMPTY]);
  });
  it("default list problems come before alternate list problems", () => {
    expect(styleStageProblems({ stages: [s("cut", 0)], altStages: { name: "Rush", stages: [s("Bad")] } })).toEqual([
      minutes("Cut"),
      BAD_NAME,
    ]);
  });
  it("the same stage name in the default and the alternate is not a duplicate", () => {
    expect(styleStageProblems({ stages: [s("cut")], altStages: { name: "Rush", stages: [s("cut")] } })).toEqual([]);
  });
});

describe("alternate name length (ruling: 1 to 40 characters after trimming)", () => {
  const ALT_LEN = "Name the alternate list in 1 to 40 characters.";
  const alt = (name: string, stages = [s("cut")]) => ({ altStages: { name, stages } });
  it("empty and spaces only are refused", () => {
    expect(styleStageProblems(alt(""))).toEqual([ALT_LEN]);
    expect(styleStageProblems(alt(" "))).toEqual([ALT_LEN]);
    expect(styleStageProblems(alt("     \t "))).toEqual([ALT_LEN]);
  });
  it("1 and 40 characters pass; 41 is refused", () => {
    expect(styleStageProblems(alt("R"))).toEqual([]);
    expect(styleStageProblems(alt("x".repeat(40)))).toEqual([]);
    expect(styleStageProblems(alt("x".repeat(41)))).toEqual([ALT_LEN]);
    // Length is counted after trimming.
    expect(styleStageProblems(alt("  " + "x".repeat(40) + "  "))).toEqual([]);
    expect(styleStageProblems(alt(" " + "x".repeat(41)))).toEqual([ALT_LEN]);
  });
  it("no alternate: no name sentence", () => {
    expect(styleStageProblems({ stages: [s("cut")] })).toEqual([]);
  });
  it("order: list problems first, then the name sentence, once", () => {
    expect(styleStageProblems({ stages: [s("cut", 0)], altStages: { name: "", stages: [] } })).toEqual([
      minutes("Cut"),
      EMPTY,
      ALT_LEN,
    ]);
  });
  it("comes before the Standard-name sentence and never pairs with it on a plain name", () => {
    const got = styleStageProblems(alt("x".repeat(41)));
    expect(got).not.toContain(ALT_NAME);
    for (const name of ["", "x".repeat(41), "Standard"]) {
      const p = styleStageProblems(alt(name));
      const i = p.indexOf(ALT_LEN);
      const j = p.indexOf(ALT_NAME);
      if (i >= 0 && j >= 0) expect(i).toBeLessThan(j);
    }
  });
});

describe("STANDARD_STAGES is frozen", () => {
  it("the array and each stage are frozen", () => {
    expect(Object.isFrozen(STANDARD_STAGES)).toBe(true);
    expect(STANDARD_STAGES.every((x) => Object.isFrozen(x))).toBe(true);
  });
});

describe("AC3 style schema", () => {
  it("old styles with no stage fields still parse", () => {
    expect(StyleFieldsSchema.safeParse(base).success).toBe(true);
    expect(StyleSchema.safeParse(base).success).toBe(true);
    const parsed = StyleFieldsSchema.parse(base);
    expect(parsed.stages).toBeUndefined();
    expect(parsed.altStages).toBeUndefined();
  });
  it("refuses a bad mode in stages and in the alternate", () => {
    const bad = { name: "cut", mode: "outsourced" };
    expect(StyleFieldsSchema.safeParse({ ...base, stages: [bad] }).success).toBe(false);
    expect(StyleFieldsSchema.safeParse({ ...base, altStages: { name: "A", stages: [bad] } }).success).toBe(false);
    expect(StageDefSchema.safeParse({ name: "cut" }).success).toBe(false);
    expect(StageDefSchema.safeParse({ name: "cut", mode: "In-house" }).success).toBe(false);
  });
  it("accepts job-work and minutes", () => {
    expect(StyleFieldsSchema.safeParse({ ...base, stages: [s("cut", 12.5, "job-work")] }).success).toBe(true);
  });
  it("alternate name 1 and 40 characters pass; empty and 41 fail", () => {
    const alt = (name: string) => ({ ...base, altStages: { name, stages: [s("cut")] } });
    expect(StyleFieldsSchema.safeParse(alt("A")).success).toBe(true);
    expect(StyleFieldsSchema.safeParse(alt("x".repeat(40))).success).toBe(true);
    expect(StyleFieldsSchema.safeParse(alt("")).success).toBe(false);
    expect(StyleFieldsSchema.safeParse(alt("x".repeat(41))).success).toBe(false);
  });
  it("alternate with no stages is refused by the schema; alternate without name is refused", () => {
    expect(StyleFieldsSchema.safeParse({ ...base, altStages: { name: "A", stages: [] } }).success).toBe(false);
    expect(StyleFieldsSchema.safeParse({ ...base, altStages: { stages: [s("cut")] } }).success).toBe(false);
  });
  it("schema refuses names the domain refuses (Cut, leading digit, 31 chars)", () => {
    for (const n of ["Cut", "1cut", "a".repeat(31)]) {
      expect(StyleFieldsSchema.safeParse({ ...base, stages: [s(n)] }).success, n).toBe(false);
    }
  });
});

// S5.1 edges: the four Making attention kinds (plan S5.1 AC 4).
import { describe, expect, it } from "vitest";
import { ATTENTION_KINDS } from "./activity";

const NEW = ["techpack-awaiting", "production-late", "inspection-due", "reinspection-needed"] as const;

describe("Making attention kinds (AC 4)", () => {
  it.each(NEW)("%s is a kind, exactly once", (k) => {
    expect(ATTENTION_KINDS.filter((x) => x === k)).toHaveLength(1);
  });

  it("every kind in the list is unique", () => {
    expect(new Set(ATTENTION_KINDS).size).toBe(ATTENTION_KINDS.length);
  });

  it("the four new kinds sit at the end, in spec order, after the warehouse kinds", () => {
    expect(ATTENTION_KINDS.slice(-4)).toEqual([...NEW]);
    expect(ATTENTION_KINDS.indexOf("arrival-documents-missing")).toBe(ATTENTION_KINDS.length - 5);
  });

  it("every kind is lower-kebab-case with no blanks (they become filter values and URL bits)", () => {
    for (const k of ATTENTION_KINDS) expect(k, k).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("near-miss spellings are not kinds", () => {
    for (const k of ["techpack-awaiting ", "tech-pack-awaiting", "re-inspection-needed", "inspection-dues", "Production-late"]) {
      expect((ATTENTION_KINDS as readonly string[]).includes(k), k).toBe(false);
    }
  });
});

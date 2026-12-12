// S-G.1 edges: promotion.manage, case.manage and audit.view pre-registered in the access matrix.
import { describe, expect, it } from "vitest";
import { ACTIONS, AREAS, ROLES, can, canSee } from "./access";
import { USER_ROLES, type UserRole } from "./masters";

const as = (role: UserRole, status: "active" | "inactive" = "active") => ({ role, status });
const who = (action: string) => USER_ROLES.filter((r) => can(as(r), action)).sort();

// Written out from the spec, not read back from access.ts.
const WAVE_G: Record<string, { area: string; roles: UserRole[] }> = {
  "promotion.manage": { area: "selling", roles: ["founder"] },
  "case.manage": { area: "selling", roles: ["founder", "support"] },
  "audit.view": { area: "settings", roles: ["auditor", "founder"] },
};
const KEYS = Object.keys(WAVE_G);

describe("the three wave G actions are in the catalogue", () => {
  it.each(KEYS)("%s appears once, in its spec area, with a non-blank label and description", (key) => {
    const found = ACTIONS.filter((a) => a.key === key);
    expect(found).toHaveLength(1);
    expect(found[0].area).toBe(WAVE_G[key].area);
    expect(found[0].label.trim()).not.toBe("");
    expect(found[0].description.trim()).not.toBe("");
  });

  it("they sit just before demo.reset, which stays last", () => {
    const keys = ACTIONS.map((a) => a.key as string);
    expect(keys.at(-1)).toBe("demo.reset");
    expect(keys.slice(-4, -1)).toEqual(["promotion.manage", "case.manage", "audit.view"]);
  });

  it("their labels do not collide with any other action's label (the roles page keys rows by label)", () => {
    for (const key of KEYS) {
      const label = ACTIONS.find((a) => a.key === key)!.label;
      expect(ACTIONS.filter((a) => a.label === label), key).toHaveLength(1);
    }
  });
});

describe("matrix: every role × the three wave G actions", () => {
  const CASES = KEYS.flatMap((key) => ROLES.map((r) => [key, r.id, WAVE_G[key].roles.includes(r.id)] as const));

  it.each(CASES)("%s × %s → %s; inactive → false", (key, role, expected) => {
    expect(can(as(role), key)).toBe(expected);
    expect(can(as(role, "inactive"), key)).toBe(false);
  });

  it.each(KEYS)("%s goes to exactly the spec's roles", (key) => {
    expect(who(key)).toEqual([...WAVE_G[key].roles].sort());
  });

  it("a user with no status counts as active for the new actions", () => {
    expect(can({ role: "founder" }, "promotion.manage")).toBe(true);
    expect(can({ role: "support" }, "case.manage")).toBe(true);
    expect(can({ role: "auditor" }, "audit.view")).toBe(true);
  });

  it("null, undefined and unknown-role users are refused", () => {
    for (const key of KEYS) {
      expect(can(null, key), key).toBe(false);
      expect(can(undefined, key), key).toBe(false);
      expect(can({ role: "Auditor" as UserRole, status: "active" }, key), key).toBe(false);
    }
  });

  it("near-miss keys are unknown and say no, even for the founder", () => {
    for (const k of ["promotion", "promotions.manage", "Promotion.manage", "case.Manage", "cases.manage", "audit", "audit.View", "audit.view ", "audit.read"]) {
      expect(can(as("founder"), k), k).toBe(false);
    }
  });
});

describe("every holder can reach the area the action lives in", () => {
  it.each(KEYS)("each role holding %s can see its area", (key) => {
    for (const r of who(key)) expect(canSee(as(r), WAVE_G[key].area), `${r} ${key}`).toBe(true);
  });

  it("settings (where audit.view lives) is visible to every role, so the auditor reaches the card", () => {
    expect(AREAS.find((a) => a.id === "settings")).toBeDefined();
    for (const r of USER_ROLES) expect(canSee(as(r), "settings"), r).toBe(true);
  });

  it("store sees Selling but holds neither new Selling action", () => {
    expect(canSee(as("store"), "selling")).toBe(true);
    expect(can(as("store"), "promotion.manage")).toBe(false);
    expect(can(as("store"), "case.manage")).toBe(false);
  });

  it("roles that cannot see Selling hold neither new Selling action", () => {
    for (const r of USER_ROLES.filter((r) => !canSee(as(r), "selling"))) {
      expect(can(as(r), "promotion.manage"), r).toBe(false);
      expect(can(as(r), "case.manage"), r).toBe(false);
    }
  });
});

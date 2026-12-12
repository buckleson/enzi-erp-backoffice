import { describe, expect, it } from "vitest";
import { CountPlanSchema, countFromPlan, countPlanProblems, dueNow, latestDue, nextDue, type CountPlan } from "./count-plan";

const weekly = (weekday: number) => ({ frequency: { kind: "weekly" as const, weekday }, active: true });
const quarterly = { frequency: { kind: "quarterly" as const }, active: true };

describe("latestDue", () => {
  it("weekly: today when it is the weekday, else the most recent one", () => {
    expect(latestDue(weekly(1), "2026-12-14")).toBe("2026-12-14"); // Monday
    expect(latestDue(weekly(1), "2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(latestDue(weekly(7), "2026-12-13")).toBe("2026-12-13");
    expect(latestDue(weekly(7), "2026-12-14")).toBe("2026-12-13");
  });
  it("weekly crosses month and year boundaries", () => {
    expect(latestDue(weekly(5), "2027-01-02")).toBe("2027-01-01"); // Sat -> Fri
    expect(latestDue(weekly(4), "2027-01-02")).toBe("2026-12-31");
    expect(latestDue(weekly(1), "2027-01-01")).toBe("2026-12-28");
  });
  it("quarterly: first day of the quarter", () => {
    expect(latestDue(quarterly, "2026-12-12")).toBe("2026-10-01");
    expect(latestDue(quarterly, "2027-01-01")).toBe("2027-01-01");
    expect(latestDue(quarterly, "2026-03-31")).toBe("2026-01-01");
    expect(latestDue(quarterly, "2026-04-01")).toBe("2026-04-01");
  });
  it("works at 00:30 local on the day, not from UTC", () => {
    const at = new Date(2026, 9, 1, 0, 30); // 1 Oct 00:30 local
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    expect(latestDue(quarterly, day)).toBe("2026-10-01");
  });
});

describe("nextDue", () => {
  it("is strictly after today", () => {
    expect(nextDue(weekly(1), "2026-12-14")).toBe("2026-12-21");
    expect(nextDue(weekly(1), "2026-12-13")).toBe("2026-12-14");
    expect(nextDue(weekly(3), "2026-12-30")).toBe("2027-01-06");
    expect(nextDue(quarterly, "2026-12-12")).toBe("2027-01-01");
    expect(nextDue(quarterly, "2026-12-31")).toBe("2027-01-01");
    expect(nextDue(quarterly, "2027-01-01")).toBe("2027-04-01");
  });
});

describe("dueNow", () => {
  it("is idempotent per due date", () => {
    expect(dueNow(weekly(1), undefined, "2026-12-14")).toBe("2026-12-14");
    expect(dueNow(weekly(1), "2026-12-14", "2026-12-14")).toBeUndefined();
    expect(dueNow(weekly(1), "2026-12-14", "2026-12-20")).toBeUndefined();
    expect(dueNow(weekly(1), "2026-12-14", "2026-12-21")).toBe("2026-12-21");
  });
  it("creates only the latest when weeks were missed", () => {
    expect(dueNow(weekly(1), "2026-11-02", "2026-12-14")).toBe("2026-12-14");
  });
  it("an inactive plan is never due", () => {
    expect(dueNow({ ...weekly(1), active: false }, undefined, "2026-12-14")).toBeUndefined();
  });
});

const plan: CountPlan = { id: "cpl-1", locationId: "loc-store-bandra", scope: ["FLOOR"], ...weekly(2), counterId: "usr-priya", createdAt: "x", updatedAt: "x" };

describe("countFromPlan and validation", () => {
  it("builds a section count from zones and a full count from 'full'", () => {
    expect(countFromPlan(plan, "2026-12-08")).toMatchObject({ type: "section", zones: ["FLOOR"], dueDate: "2026-12-08", planId: "cpl-1", counterId: "usr-priya" });
    expect(countFromPlan({ ...plan, scope: "full" }, "2026-12-08")).toMatchObject({ type: "full", zones: [] });
  });
  it("schema rejects weekday 0 and 8 and an empty zone list", () => {
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "weekly", weekday: 0 } }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "weekly", weekday: 8 } }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, scope: [] }).success).toBe(false);
    expect(CountPlanSchema.safeParse(plan).success).toBe(true);
  });
  it("problems: place, zone, weekday, counter", () => {
    expect(countPlanProblems({ locationId: "", scope: [], frequency: { kind: "weekly", weekday: 9 }, counterId: "" })).toHaveLength(4);
    expect(countPlanProblems({ locationId: "a", scope: "full", frequency: { kind: "quarterly" }, counterId: "u" })).toEqual([]);
  });
});

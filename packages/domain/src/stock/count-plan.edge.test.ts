// S4.6.2 edges: count-plan due-date maths, validation and the count a plan makes (plan S4.6.2).
process.env.TZ = "Asia/Kolkata"; // the business runs on IST; local dates below are IST

import { describe, expect, it } from "vitest";
import { localToday } from "../dates";
import { CountPlanSchema, countFromPlan, countPlanProblems, dueNow, latestDue, nextDue, type CountPlan } from "./count-plan";

const weekly = (weekday: number) => ({ frequency: { kind: "weekly" as const, weekday }, active: true });
const quarterly = { frequency: { kind: "quarterly" as const }, active: true };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD plus n days, computed in UTC so it does not share code with the subject. */
const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const plan: CountPlan = {
  id: "cpl-1",
  locationId: "loc-store-bandra",
  scope: ["FLOOR"],
  frequency: { kind: "weekly", weekday: 1 },
  counterId: "usr-priya",
  active: true,
  createdAt: "x",
  updatedAt: "x",
};

describe("weekly on each weekday: the day, the day before, the day after", () => {
  // Mon 2026-12-14 … Sun 2026-12-20
  for (let w = 1; w <= 7; w++) {
    const due = add("2026-12-13", w);
    it(`weekday ${w} (${due})`, () => {
      expect(latestDue(weekly(w), due)).toBe(due);
      expect(latestDue(weekly(w), add(due, -1))).toBe(add(due, -7));
      expect(latestDue(weekly(w), add(due, 1))).toBe(due);
      expect(nextDue(weekly(w), add(due, -1))).toBe(due);
      expect(nextDue(weekly(w), due)).toBe(add(due, 7));
      expect(nextDue(weekly(w), add(due, 1))).toBe(add(due, 7));
      // the previous week's count exists: nothing the day before, a new one on the day, nothing again the day after
      expect(dueNow(weekly(w), add(due, -7), add(due, -1))).toBeUndefined();
      expect(dueNow(weekly(w), add(due, -7), due)).toBe(due);
      expect(dueNow(weekly(w), due, add(due, 1))).toBeUndefined();
    });
  }
});

describe("00:30 and 23:59 IST", () => {
  it("00:30 IST Monday is Monday's due; 23:59 IST Sunday is still last week's", () => {
    const early = localToday(new Date("2026-12-13T19:00:00Z")); // 00:30 IST Mon 14 Dec (still Sunday in UTC)
    const late = localToday(new Date("2026-12-13T18:29:00Z")); // 23:59 IST Sun 13 Dec
    expect(early).toBe("2026-12-14");
    expect(late).toBe("2026-12-13");
    expect(dueNow(weekly(1), "2026-12-07", early)).toBe("2026-12-14");
    expect(dueNow(weekly(1), "2026-12-07", late)).toBeUndefined();
  });

  it("00:30 IST on 1 Oct starts the quarter; 23:59 IST on 30 Sep does not", () => {
    const early = localToday(new Date("2026-09-30T19:00:00Z"));
    const late = localToday(new Date("2026-09-30T18:29:00Z"));
    expect(latestDue(quarterly, early)).toBe("2026-10-01");
    expect(latestDue(quarterly, late)).toBe("2026-07-01");
  });
});

describe("weekly across week, month, quarter and year ends", () => {
  it.each([
    // [weekday, today, latest, next]
    [7, "2026-12-20", "2026-12-20", "2026-12-27"], // week end (Sunday)
    [1, "2026-12-20", "2026-12-14", "2026-12-21"],
    [1, "2026-12-01", "2026-11-30", "2026-12-07"], // month end (Mon 30 Nov)
    [3, "2027-03-31", "2027-03-31", "2027-04-07"], // quarter end (Wed 31 Mar)
    [4, "2027-04-01", "2027-04-01", "2027-04-08"],
    [3, "2027-04-01", "2027-03-31", "2027-04-07"],
    [4, "2026-12-31", "2026-12-31", "2027-01-07"], // year end (Thu 31 Dec)
    [5, "2026-12-31", "2026-12-25", "2027-01-01"],
    [4, "2027-01-01", "2026-12-31", "2027-01-07"],
    [2, "2028-03-01", "2028-02-29", "2028-03-07"], // leap day
    [6, "2026-01-01", "2025-12-27", "2026-01-03"],
  ])("weekday %i on %s: latest %s, next %s", (w, today, latest, next) => {
    expect(latestDue(weekly(w), today)).toBe(latest);
    expect(nextDue(weekly(w), today)).toBe(next);
  });
});

describe("quarterly on 1 Jan / 1 Apr / 1 Jul / 1 Oct and the day before", () => {
  it.each([
    ["2027-01-01", "2026-12-31", "2026-10-01"],
    ["2027-04-01", "2027-03-31", "2027-01-01"],
    ["2027-07-01", "2027-06-30", "2027-04-01"],
    ["2027-10-01", "2027-09-30", "2027-07-01"],
  ])("%s", (start, before, previous) => {
    expect(latestDue(quarterly, start)).toBe(start);
    expect(latestDue(quarterly, before)).toBe(previous);
    expect(nextDue(quarterly, before)).toBe(start);
    expect(nextDue(quarterly, start) > start).toBe(true);
    expect(dueNow(quarterly, previous, before)).toBeUndefined();
    expect(dueNow(quarterly, previous, start)).toBe(start);
    expect(dueNow(quarterly, start, start)).toBeUndefined();
  });

  it("next after 1 Oct is 1 Jan of the next year", () => {
    expect(nextDue(quarterly, "2027-10-01")).toBe("2028-01-01");
  });
});

describe("every day of 2026–2028: well-formed and ordered", () => {
  it("latest <= today < next, a 7-day or one-quarter gap, never NaN", () => {
    for (let day = "2026-01-01"; day <= "2028-12-31"; day = add(day, 1)) {
      for (const p of [weekly(1), weekly(4), weekly(7), quarterly]) {
        const l = latestDue(p, day);
        const n = nextDue(p, day);
        expect(l, day).toMatch(DAY);
        expect(n, day).toMatch(DAY);
        expect(l <= day && day < n, `${day} ${l} ${n}`).toBe(true);
        if (p.frequency.kind === "weekly") {
          expect(add(l, 7), day).toBe(n);
          expect(new Date(`${l}T00:00:00Z`).getUTCDay() || 7).toBe(p.frequency.weekday);
        } else expect(n.slice(8)).toBe("01");
      }
    }
  });
});

describe("plan state in dueNow", () => {
  it("an inactive plan is never due, even with no count yet or on its due day", () => {
    const off = { ...weekly(1), active: false };
    expect(dueNow(off, undefined, "2026-12-14")).toBeUndefined();
    expect(dueNow(off, "2026-12-07", "2026-12-14")).toBeUndefined();
    expect(dueNow({ ...quarterly, active: false }, undefined, "2027-01-01")).toBeUndefined();
  });

  it("a plan moved to a later weekday after this week's count makes the new day's count", () => {
    // counted Monday 14 Dec, plan edited to Wednesday
    expect(dueNow(weekly(3), "2026-12-14", "2026-12-15")).toBeUndefined(); // Wed 9 Dec < Mon 14
    expect(dueNow(weekly(3), "2026-12-14", "2026-12-16")).toBe("2026-12-16");
  });

  it("a plan moved to an earlier weekday makes no duplicate for a date already covered", () => {
    // counted Wednesday 16 Dec, plan edited to Monday: Monday 14 Dec is before the last count
    expect(dueNow(weekly(1), "2026-12-16", "2026-12-16")).toBeUndefined();
    expect(dueNow(weekly(1), "2026-12-16", "2026-12-20")).toBeUndefined();
    expect(dueNow(weekly(1), "2026-12-16", "2026-12-21")).toBe("2026-12-21");
  });

  it("a last count dated after today (a future due date) blocks until a later due date", () => {
    expect(dueNow(weekly(1), "2026-12-21", "2026-12-14")).toBeUndefined();
  });

  it("missed weeks are not back-filled: only the latest due date", () => {
    expect(dueNow(weekly(1), "2026-01-05", "2026-12-16")).toBe("2026-12-14");
    expect(dueNow(quarterly, "2025-01-01", "2026-12-12")).toBe("2026-10-01");
  });
});

describe("countFromPlan", () => {
  it("carries plan id, counter, place and due date; a system creator; no bins", () => {
    const c = countFromPlan(plan, "2026-12-14");
    expect(c).toEqual({ type: "section", locationId: "loc-store-bandra", zones: ["FLOOR"], bins: [], dueDate: "2026-12-14", counterId: "usr-priya", planId: "cpl-1", createdBy: "system" });
  });

  it("records: a quarterly plan with zones makes a section count (scope wins, not frequency)", () => {
    const c = countFromPlan({ ...plan, scope: ["FLOOR"], frequency: { kind: "quarterly" } }, "2027-01-01");
    expect(c.type).toBe("section");
    expect(c.zones).toEqual(["FLOOR"]);
  });

  it("records: a weekly full-scope plan makes a full count", () => {
    expect(countFromPlan({ ...plan, scope: "full" }, "2026-12-14")).toMatchObject({ type: "full", zones: [] });
  });
});

describe("CountPlanSchema boundaries", () => {
  it.each([
    [1, true],
    [7, true],
    [0, false],
    [8, false],
    [1.5, false],
    [-1, false],
  ])("weekday %s -> %s", (weekday, ok) => {
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "weekly", weekday } }).success).toBe(ok);
  });

  it("rejects a missing weekday, an unknown kind, an empty zone name, no place and no counter", () => {
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "weekly" } }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "monthly" } }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, scope: [""] }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, locationId: "" }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, counterId: "" }).success).toBe(false);
    expect(CountPlanSchema.safeParse({ ...plan, active: undefined }).success).toBe(false);
  });

  it("records: the schema accepts a quarterly plan with zones and a weekly full plan", () => {
    expect(CountPlanSchema.safeParse({ ...plan, frequency: { kind: "quarterly" }, scope: ["FLOOR"] }).success).toBe(true);
    expect(CountPlanSchema.safeParse({ ...plan, scope: "full" }).success).toBe(true);
  });
});

describe("countPlanProblems", () => {
  const ok = { locationId: "loc-store-bandra", scope: ["FLOOR"] as string[], frequency: { kind: "weekly", weekday: 1 }, counterId: "usr-priya" };

  it("a valid weekly plan has no problems", () => {
    expect(countPlanProblems(ok)).toEqual([]);
  });

  it("no place", () => {
    expect(countPlanProblems({ ...ok, locationId: "" })).toEqual(["Choose the place to count."]);
  });

  it("weekly without zones: an empty list or 'full'", () => {
    expect(countPlanProblems({ ...ok, scope: [] })).toEqual(["Choose at least one zone for a weekly section count."]);
    expect(countPlanProblems({ ...ok, scope: "full" })).toEqual(["Choose at least one zone for a weekly section count."]);
  });

  it.each([0, 8, 1.5, Number.NaN, undefined])("weekday %s asks for the weekday", (weekday) => {
    expect(countPlanProblems({ ...ok, frequency: { kind: "weekly", weekday } })).toEqual(["Choose the weekday."]);
  });

  it.each([1, 7])("weekday %i is fine", (weekday) => {
    expect(countPlanProblems({ ...ok, frequency: { kind: "weekly", weekday } })).toEqual([]);
  });

  it("no counter", () => {
    expect(countPlanProblems({ ...ok, counterId: "" })).toEqual(["Choose who counts."]);
  });

  it("records: a quarterly plan with zones is not flagged", () => {
    expect(countPlanProblems({ ...ok, frequency: { kind: "quarterly" }, scope: ["FLOOR"] })).toEqual([]);
  });

  it("everything missing lists each problem once, in order", () => {
    expect(countPlanProblems({ locationId: "", scope: [], frequency: { kind: "weekly", weekday: 0 }, counterId: "" })).toEqual([
      "Choose the place to count.",
      "Choose the weekday.",
      "Choose at least one zone for a weekly section count.",
      "Choose who counts.",
    ]);
  });
});

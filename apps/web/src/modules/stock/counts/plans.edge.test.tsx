// S4.6.2 edges: count plans make planned counts on loading Counts; plans screen access, form and display (plan S4.6.2).
process.env.TZ = "Asia/Kolkata"; // local dates are IST

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { readUsers, saveUsers } from "@/src/data/users";
import { canCountAt } from "@enzi/domain/stock/count";
import { CountsList } from "./counts-list";
import { ALL, cancelCount, countPlanRepo, countRepo, ensurePlannedCounts } from "./data";
import { CountPlans } from "./plans";

const params = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/stock/counts", useSearchParams: () => params.value }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

beforeEach(() => {
  resetAll();
  localStorage.clear();
  params.value = new URLSearchParams();
});

afterEach(() => vi.useRealTimers());

const PLANS_KEY = "enzi:v1:count-plans";
const counts = async () => (await countRepo.list(ALL)).items;
const ofPlan = async (planId: string) => (await counts()).filter((c) => c.planId === planId);
const dueDates = async (planId: string) => (await ofPlan(planId)).map((c) => c.dueDate).sort();
const perPlanAndDate = async () => {
  const keys = (await counts()).filter((c) => c.planId).map((c) => `${c.planId}|${c.dueDate}`);
  return { keys, unique: new Set(keys).size };
};
/** Only the given plan in the store. */
const onlyPlan = async (p: Partial<{ scope: string[] | "full"; frequency: { kind: "weekly"; weekday: number } | { kind: "quarterly" }; counterId: string; active: boolean; locationId: string }> = {}) => {
  localStorage.setItem(PLANS_KEY, "[]");
  return countPlanRepo.create({ locationId: "loc-store-bandra", scope: ["FLOOR"], frequency: { kind: "weekly", weekday: 1 }, counterId: "usr-priya", active: true, ...p } as never);
};
/** Freezes Date (only) at a local IST moment. */
const at = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};
const choose = async (label: string, option: string | RegExp) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const options = async (label: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  const names = (await screen.findAllByRole("option")).map((o) => o.textContent ?? "");
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  return names;
};
const noJunk = () => {
  expect(document.body.textContent).not.toMatch(/undefined|NaN|Invalid Date|null/);
};

/* ---------- seed ---------- */

describe("seed plans", () => {
  it("on Saturday 12 Dec: one count for each of the five plans, at the latest due date, with the seeded counter", async () => {
    const before = await counts();
    expect(await ensurePlannedCounts("2026-12-12")).toBe(5);
    const made = (await counts()).filter((c) => c.planId);
    const by = Object.fromEntries(made.map((c) => [c.planId, c]));
    expect(by["cpl-seed-1"]).toMatchObject({ locationId: "loc-store-bandra", type: "section", zones: ["FLOOR"], dueDate: "2026-12-07", counterId: "usr-priya" });
    expect(by["cpl-seed-2"]).toMatchObject({ locationId: "loc-store-khan", dueDate: "2026-12-08", counterId: "usr-rajesh" });
    expect(by["cpl-seed-3"]).toMatchObject({ locationId: "loc-store-indira", dueDate: "2026-12-09", counterId: "usr-rajesh" });
    expect(by["cpl-seed-4"]).toMatchObject({ locationId: "loc-store-jubilee", dueDate: "2026-12-10", counterId: "usr-rajesh" });
    expect(by["cpl-seed-5"]).toMatchObject({ locationId: "loc-bhiwandi", type: "full", zones: [], dueDate: "2026-10-01", counterId: "usr-rajesh" });
    const numbers = (await counts()).map((c) => c.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(made.every((c) => c.status === "planned" && c.lines.length === 0 && c.createdBy === "system")).toBe(true);
    expect((await counts()).length).toBe(before.length + 5);
  });
});

/* ---------- due dates through ensure ---------- */

describe("ensurePlannedCounts due dates", () => {
  it("weekly Monday plan: Sunday makes last Monday's, Monday makes today's, Tuesday makes nothing more", async () => {
    const p = await onlyPlan();
    expect(await ensurePlannedCounts("2026-12-13")).toBe(1);
    expect(await ensurePlannedCounts("2026-12-13")).toBe(0);
    expect(await ensurePlannedCounts("2026-12-14")).toBe(1);
    expect(await ensurePlannedCounts("2026-12-15")).toBe(0);
    expect(await dueDates(p.id)).toEqual(["2026-12-07", "2026-12-14"]);
  });

  it("00:30 IST Monday (Sunday in UTC) uses Monday", async () => {
    const p = await onlyPlan();
    at("2026-12-13T19:00:00Z");
    expect(await ensurePlannedCounts()).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-14"]);
  });

  it("23:59 IST Sunday uses the previous Monday, and 00:30 IST Monday then adds this Monday", async () => {
    const p = await onlyPlan();
    at("2026-12-13T18:29:00Z");
    expect(await ensurePlannedCounts()).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-07"]);
    vi.setSystemTime(new Date("2026-12-13T19:00:00Z"));
    expect(await ensurePlannedCounts()).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-07", "2026-12-14"]);
  });

  it("across the year end: Thursday plan on 31 Dec, 1 Jan and 7 Jan", async () => {
    const p = await onlyPlan({ frequency: { kind: "weekly", weekday: 4 } });
    await ensurePlannedCounts("2026-12-31");
    await ensurePlannedCounts("2027-01-01");
    await ensurePlannedCounts("2027-01-06");
    await ensurePlannedCounts("2027-01-07");
    expect(await dueDates(p.id)).toEqual(["2026-12-31", "2027-01-07"]);
  });

  it("quarterly: nothing new on 31 Dec after the October count, one on 1 Jan", async () => {
    const p = await onlyPlan({ scope: "full", frequency: { kind: "quarterly" }, locationId: "loc-bhiwandi", counterId: "usr-rajesh" });
    await ensurePlannedCounts("2026-12-12");
    expect(await ensurePlannedCounts("2026-12-31")).toBe(0);
    expect(await ensurePlannedCounts("2027-01-01")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-10-01", "2027-01-01"]);
    expect((await ofPlan(p.id)).every((c) => c.type === "full")).toBe(true);
  });

  it("missed weeks are not back-filled", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-11-02");
    expect(await ensurePlannedCounts("2026-12-16")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-11-02", "2026-12-14"]);
  });

  it("no plans: nothing made, nothing thrown", async () => {
    localStorage.setItem(PLANS_KEY, "[]");
    const before = (await counts()).length;
    expect(await ensurePlannedCounts("2026-12-14")).toBe(0);
    expect((await counts()).length).toBe(before);
  });
});

/* ---------- plan state ---------- */

describe("plan state", () => {
  it("an inactive plan makes nothing; switched on later it makes only the latest due date", async () => {
    const p = await onlyPlan({ active: false });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(0);
    await countPlanRepo.update(p.id, { active: true });
    expect(await ensurePlannedCounts("2026-12-29")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-28"]);
  });

  it("edited from Monday to Wednesday after Monday's count: nothing on Tuesday, Wednesday's on Wednesday", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-12-14");
    await countPlanRepo.update(p.id, { frequency: { kind: "weekly", weekday: 3 } });
    expect(await ensurePlannedCounts("2026-12-15")).toBe(0);
    expect(await ensurePlannedCounts("2026-12-16")).toBe(1);
    expect(await ensurePlannedCounts("2026-12-16")).toBe(0);
    expect(await dueDates(p.id)).toEqual(["2026-12-14", "2026-12-16"]);
  });

  it("edited from Wednesday to Monday after Wednesday's count: no duplicate for the Monday already passed", async () => {
    const p = await onlyPlan({ frequency: { kind: "weekly", weekday: 3 } });
    await ensurePlannedCounts("2026-12-16");
    await countPlanRepo.update(p.id, { frequency: { kind: "weekly", weekday: 1 } });
    expect(await ensurePlannedCounts("2026-12-16")).toBe(0);
    expect(await ensurePlannedCounts("2026-12-20")).toBe(0);
    expect(await ensurePlannedCounts("2026-12-21")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-16", "2026-12-21"]);
  });

  /** The planned count went to someone active who may count at the place, with a note naming the old counter. */
  const expectFallback = async (planId: string, oldName: string, locationId = "loc-store-bandra") => {
    const [c] = await ofPlan(planId);
    const who = readUsers().find((u) => u.id === c.counterId);
    expect(who?.status).toBe("active");
    expect(canCountAt(who!, locationId)).toBe(true);
    expect(c.note).toBe(`Counter changed: ${oldName} is not active`);
    return c;
  };

  it("a deleted (unknown) counter: the count goes to an active user who may count there, with a note", async () => {
    const p = await onlyPlan({ counterId: "usr-gone" });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(1);
    expect((await expectFallback(p.id, "usr-gone")).counterId).not.toBe("usr-gone");
  });

  it("an inactive counter: the count goes to an active user who may count there, with a note", async () => {
    saveUsers(readUsers().map((u) => (u.id === "usr-priya" ? { ...u, status: "inactive" as const } : u)));
    const priya = readUsers().find((u) => u.id === "usr-priya")!;
    expect(priya.status).toBe("inactive");
    const p = await onlyPlan();
    expect(await ensurePlannedCounts("2026-12-14")).toBe(1);
    expect((await expectFallback(p.id, priya.name)).counterId).not.toBe("usr-priya");
  });

  it("an inactive counter at a store: a store manager of another store is never the fallback", async () => {
    saveUsers(readUsers().map((u) => (u.id === "usr-rajesh" ? { ...u, status: "inactive" as const } : u)));
    const p = await onlyPlan({ locationId: "loc-store-khan", counterId: "usr-rajesh" });
    await ensurePlannedCounts("2026-12-14");
    const c = await expectFallback(p.id, readUsers().find((u) => u.id === "usr-rajesh")!.name, "loc-store-khan");
    expect(c.counterId).not.toBe("usr-priya");
  });

  it("an active counter: no note", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-12-14");
    const [c] = await ofPlan(p.id);
    expect(c.counterId).toBe("usr-priya");
    expect(c.note).toBeUndefined();
  });

  it("a deleted plan makes nothing more, and its counts keep their planId", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-12-14");
    await countPlanRepo.remove(p.id);
    expect(await ensurePlannedCounts("2026-12-21")).toBe(0);
    expect(await dueDates(p.id)).toEqual(["2026-12-14"]);
  });
});

/* ---------- existing counts ---------- */

describe("a count from the plan already moved on", () => {
  it("submitted, then approved: no new count until the next due date", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-12-14");
    const [c] = await ofPlan(p.id);
    await countRepo.update(c.id, { status: "submitted", submittedAt: new Date().toISOString() });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(0);
    await countRepo.update(c.id, { status: "approved", decidedAt: new Date().toISOString(), decidedBy: "usr-sujith" });
    expect(await ensurePlannedCounts("2026-12-20")).toBe(0);
    expect(await ensurePlannedCounts("2026-12-21")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-14", "2026-12-21"]);
    expect((await countRepo.get(c.id))?.status).toBe("approved");
  });

  it("records: a cancelled count still covers its due date (no replacement made)", async () => {
    const p = await onlyPlan();
    await ensurePlannedCounts("2026-12-14");
    await cancelCount((await ofPlan(p.id))[0].id);
    expect(await ensurePlannedCounts("2026-12-15")).toBe(0);
    expect(await dueDates(p.id)).toEqual(["2026-12-14"]);
  });

  it("a hand-planned count at the same place does not stand in for the plan", async () => {
    const p = await onlyPlan();
    await countRepo.create({ number: "CNT-000900", type: "section", locationId: "loc-store-bandra", zones: ["FLOOR"], bins: [], dueDate: "2026-12-14", counterId: "usr-priya", status: "planned", lines: [], createdBy: "usr-sujith" });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(1);
    expect(await dueDates(p.id)).toEqual(["2026-12-14"]);
  });
});

/* ---------- idempotency ---------- */

describe("idempotency", () => {
  it("reload: a fresh module instance re-reads storage and makes nothing new", async () => {
    await ensurePlannedCounts("2026-12-14");
    const n = (await counts()).length;
    vi.resetModules();
    const fresh = await import("./data");
    expect(await fresh.ensurePlannedCounts("2026-12-14")).toBe(0);
    expect((await counts()).length).toBe(n);
  });

  it("three overlapping calls in one tab: one count per plan and due date", async () => {
    await Promise.all([ensurePlannedCounts("2026-12-14"), ensurePlannedCounts("2026-12-14"), ensurePlannedCounts("2026-12-14")]);
    const { keys, unique } = await perPlanAndDate();
    expect(keys).toHaveLength(5);
    expect(unique).toBe(5);
  });

  it("two tabs (two module instances, separate queues) calling at once: one count per plan and due date", async () => {
    vi.resetModules();
    const tabA = await import("./data");
    vi.resetModules();
    const tabB = await import("./data");
    await Promise.all([tabA.ensurePlannedCounts("2026-12-14"), tabB.ensurePlannedCounts("2026-12-14")]);
    const { keys, unique } = await perPlanAndDate();
    expect(unique).toBe(5);
    expect(keys).toHaveLength(5);
  });

  it("two tabs: count numbers never repeat", async () => {
    vi.resetModules();
    const tabA = await import("./data");
    vi.resetModules();
    const tabB = await import("./data");
    await Promise.all([tabA.ensurePlannedCounts("2026-12-14"), tabB.ensurePlannedCounts("2026-12-14")]);
    const numbers = (await counts()).map((c) => c.number);
    expect(numbers.every((n) => /^CNT-\d{6}$/.test(n))).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("three tabs, then the next week in two tabs: count numbers never repeat", async () => {
    const tabs = [];
    for (let i = 0; i < 3; i++) {
      vi.resetModules();
      tabs.push(await import("./data"));
    }
    await Promise.all(tabs.map((t) => t.ensurePlannedCounts("2026-12-14")));
    await Promise.all(tabs.slice(0, 2).map((t) => t.ensurePlannedCounts("2026-12-21")));
    const { keys, unique } = await perPlanAndDate();
    expect(unique).toBe(keys.length);
    const numbers = (await counts()).map((c) => c.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("Counts mounted twice under StrictMode: one count per plan and due date", async () => {
    at("2026-12-14T06:30:00Z"); // Mon 12:00 IST
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    render(
      <StrictMode>
        <AppProviders>
          <CountsList />
          <CountsList />
        </AppProviders>
      </StrictMode>,
    );
    await waitFor(async () => expect((await perPlanAndDate()).keys).toHaveLength(5));
    await new Promise((r) => setTimeout(r, 50));
    const { keys, unique } = await perPlanAndDate();
    expect(keys).toHaveLength(5);
    expect(unique).toBe(5);
  });
});

/* ---------- Counts screen ---------- */

describe("Counts screen with plans", () => {
  it("opening Counts makes the due counts, lists them with 'From plan', and shows no undefined or NaN", async () => {
    at("2026-12-12T06:30:00Z"); // Sat 12:00 IST
    renderAs(<CountsList />, "usr-sujith");
    const table = await screen.findByRole("table", { name: "8 of 8 counts" });
    const fromPlan = within(table).getAllByRole("link", { name: "From plan" });
    expect(fromPlan).toHaveLength(5);
    for (const l of fromPlan) expect(l).toHaveAttribute("href", "/stock/counts/plans");
    expect(within(table).getByRole("columnheader", { name: "Source" })).toBeInTheDocument();
    noJunk();
  });

  it("every role sees 'Count plans'; only counters see 'Plan a count'", async () => {
    localStorage.setItem(PLANS_KEY, "[]");
    for (const [id, plans] of [["usr-sujith", true], ["usr-rajesh", true], ["usr-priya", true], ["usr-farah", false], ["usr-aditi", false], ["usr-kabir", false], ["usr-meera", false], ["usr-neha", false], ["usr-anil", false]] as const) {
      const { unmount } = renderAs(<CountsList />, id);
      await screen.findByRole("table", { name: /counts$/ });
      expect(screen.getByRole("link", { name: "Count plans" }), id).toHaveAttribute("href", "/stock/counts/plans");
      expect(!!screen.queryByRole("link", { name: "Plan a count" }), id).toBe(plans);
      unmount();
    }
  });
});

/* ---------- Count plans screen ---------- */

describe("Count plans screen: roles", () => {
  it.each([
    ["usr-sujith", 5, 5, true],
    ["usr-rajesh", 5, 5, true],
    ["usr-priya", 1, 1, true],
    ["usr-farah", 5, 0, false],
    ["usr-aditi", 5, 0, false],
    ["usr-kabir", 5, 0, false],
    ["usr-meera", 5, 0, false],
    ["usr-neha", 5, 0, false],
    ["usr-anil", 5, 0, false],
  ] as const)("%s sees %i plans, may edit %i, may add: %s", async (id, seen, edits, add) => {
    renderAs(<CountPlans />, id);
    expect(await screen.findByText(`${seen} ${seen === 1 ? "plan" : "plans"}`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryAllByRole("button", { name: /Edit plan for/ })).toHaveLength(edits));
    expect(!!screen.queryByRole("button", { name: "Add a plan" })).toBe(add);
    noJunk();
  });

  it("a store manager with another store's plan id in the URL sees no form and no other store's plan", async () => {
    params.value = new URLSearchParams("id=cpl-seed-2");
    renderAs(<CountPlans />, "usr-priya");
    expect(await screen.findByText("1 plan")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Count plan" })).toBeNull();
    expect(screen.queryByText(/Khan/)).toBeNull();
    expect(screen.getAllByRole("button", { name: /Edit plan for/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Edit plan for/ }).getAttribute("aria-label")).toMatch(/Bandra/);
  });

  it("a store manager adding a plan can only choose their own store", async () => {
    renderAs(<CountPlans />, "usr-priya");
    fireEvent.click(await screen.findByRole("button", { name: "Add a plan" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Place" })).toHaveTextContent("Mumbai Bandra store"));
    expect(await options("Place")).toEqual(["Mumbai Bandra store"]);
  });
});

describe("Count plans screen: display", () => {
  it("an inactive plan shows 'Paused'; an unknown counter and an unknown place show no undefined", async () => {
    localStorage.setItem(PLANS_KEY, "[]");
    await countPlanRepo.create({ locationId: "loc-store-bandra", scope: ["FLOOR"], frequency: { kind: "weekly", weekday: 7 }, counterId: "usr-gone", active: false } as never);
    await countPlanRepo.create({ locationId: "loc-gone", scope: "full", frequency: { kind: "quarterly" }, counterId: "usr-rajesh", active: true } as never);
    renderAs(<CountPlans />, "usr-sujith");
    expect(await screen.findByText("2 plans")).toBeInTheDocument();
    expect(await screen.findByText("Paused")).toBeInTheDocument();
    expect(screen.getByText("Every Sunday")).toBeInTheDocument();
    expect(screen.getByText("Each quarter")).toBeInTheDocument();
    expect(await screen.findByText("loc-gone")).toBeInTheDocument();
    noJunk();
  });

  it("no plans: the empty text", async () => {
    localStorage.setItem(PLANS_KEY, "[]");
    renderAs(<CountPlans />, "usr-sujith");
    expect(await screen.findByText("No count plans yet.")).toBeInTheDocument();
  });
});

describe("Count plans screen: form", () => {
  it("weekly with a place and a counter but no zone: only the zone problem; nothing saved", async () => {
    localStorage.setItem(PLANS_KEY, "[]");
    renderAs(<CountPlans />, "usr-sujith");
    fireEvent.click(await screen.findByRole("button", { name: "Add a plan" }));
    await choose("Place", "Mumbai Bandra store");
    await choose("Counter", /Priya/);
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Choose at least one zone for a weekly section count."]);
    expect((await countPlanRepo.list(ALL)).items).toHaveLength(0);
  });

  it("records: switching an existing zone plan to quarterly saves it as a full count (zones dropped)", async () => {
    renderAs(<CountPlans />, "usr-priya");
    fireEvent.click(await screen.findByRole("button", { name: /Edit plan for/ }));
    await choose("How often", /Each quarter/);
    expect(screen.queryByRole("combobox", { name: "Weekday" })).toBeNull();
    expect(screen.queryByText("Zones to count")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(async () => expect((await countPlanRepo.get("cpl-seed-1"))?.frequency).toEqual({ kind: "quarterly" }));
    expect((await countPlanRepo.get("cpl-seed-1"))?.scope).toBe("full");
  });

  it("editing keeps the weekday and saves a new one", async () => {
    renderAs(<CountPlans />, "usr-priya");
    fireEvent.click(await screen.findByRole("button", { name: /Edit plan for/ }));
    expect(screen.getByRole("combobox", { name: "Weekday" })).toHaveTextContent("Monday");
    await choose("Weekday", "Sunday");
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(async () => expect((await countPlanRepo.get("cpl-seed-1"))?.frequency).toEqual({ kind: "weekly", weekday: 7 }));
    expect((await countPlanRepo.get("cpl-seed-1"))?.scope).toEqual(["FLOOR"]);
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ALL, countPlanRepo, countRepo, ensurePlannedCounts } from "./data";
import { CountPlans } from "./plans";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: Object.assign(vi.fn(), { success: vi.fn() }) }));

beforeEach(() => localStorage.clear());

const counts = async () => (await countRepo.list(ALL)).items;

describe("ensurePlannedCounts", () => {
  it("creates one count per due plan with the plan's scope, due date and counter, once", async () => {
    const before = (await counts()).length;
    const made = await ensurePlannedCounts("2026-12-14"); // a Monday
    const fresh = (await counts()).slice(before);
    expect(made).toBe(fresh.length);
    const bandra = fresh.find((c) => c.planId === "cpl-seed-1")!;
    expect(bandra).toMatchObject({ type: "section", zones: ["FLOOR"], dueDate: "2026-12-14", counterId: "usr-priya", status: "planned", locationId: "loc-store-bandra" });
    expect(fresh.find((c) => c.planId === "cpl-seed-5")).toMatchObject({ type: "full", dueDate: "2026-10-01" });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(0);
    expect((await counts()).length).toBe(before + fresh.length);
  });

  it("two overlapping runs make no duplicates", async () => {
    await Promise.all([ensurePlannedCounts("2026-12-14"), ensurePlannedCounts("2026-12-14")]);
    const plan1 = (await counts()).filter((c) => c.planId === "cpl-seed-1");
    expect(plan1).toHaveLength(1);
  });

  it("makes the next one only when the next due date arrives", async () => {
    await ensurePlannedCounts("2026-12-14");
    expect(await ensurePlannedCounts("2026-12-20")).toBeGreaterThanOrEqual(0);
    expect((await counts()).filter((c) => c.planId === "cpl-seed-1")).toHaveLength(1);
    await ensurePlannedCounts("2026-12-21");
    expect((await counts()).filter((c) => c.planId === "cpl-seed-1").map((c) => c.dueDate).sort()).toEqual(["2026-12-14", "2026-12-21"]);
  });

  it("skips an inactive plan", async () => {
    for (const p of (await countPlanRepo.list(ALL)).items) await countPlanRepo.update(p.id, { active: false });
    expect(await ensurePlannedCounts("2026-12-14")).toBe(0);
  });
});

describe("Count plans screen", () => {
  it("a store manager sees only their own store's plan and can edit it", async () => {
    renderAs(<CountPlans />, "usr-priya");
    expect(await screen.findByRole("button", { name: /Edit plan for/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Edit plan for/ })).toHaveLength(1);
    expect(screen.queryByText("Bhiwandi", { exact: false })).toBeNull();
  });

  it("the founder sees every plan; the auditor sees them read-only", async () => {
    const { unmount } = renderAs(<CountPlans />, "usr-sujith");
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Edit plan for/ })).toHaveLength(5));
    unmount();
    renderAs(<CountPlans />, "usr-anil");
    expect(await screen.findByText("5 plans")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit plan for/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add a plan" })).toBeNull();
  });

  it("the form asks for a place, a zone and a counter", async () => {
    renderAs(<CountPlans />, "usr-sujith");
    fireEvent.click(await screen.findByRole("button", { name: "Add a plan" }));
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Choose the place to count.");
    expect(alert).toHaveTextContent("Choose at least one zone");
    expect(alert).toHaveTextContent("Choose who counts.");
  });
});

// S5.12 edges: production order detail - facts, stage table, report progress, late reasons, notify, materials, history.
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Ctx } from "@enzi/domain/procurement/requisition";
import { outboxRepo } from "@/src/data/outbox";
import materialSeed from "@/src/data/seed/stock/material-movements.json";
import users from "@/src/data/seed/users.json";
import { poRepo } from "@/src/modules/buying/purchase-orders/data";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { supplierRepo } from "@/src/modules/buying/suppliers/data";

import ViewPage from "@/app/(console)/making/production-orders/view/page";
import { lateReason, productionOrderRepo, reportStage } from "./data";
import { ProductionOrderDetail } from "./detail";

const toast = vi.hoisted(() => vi.fn());
const params = vi.hoisted(() => ({ q: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(params.q) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});
beforeEach(() => {
  localStorage.clear();
  toast.mockClear();
  params.q = "";
  // 12:00 IST on 13 Dec 2026.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T06:30:00Z") });
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => vi.useRealTimers());

const PRD = "prd-000001";
const PO = "po-in-000224";
const TODAY = "2026-12-13";
const MANAGERS = ["usr-sujith", "usr-aditi"];
const ROLES = users.map((u) => [u.id, u.role] as const);
const aditi: Ctx = { user: { id: "usr-aditi", name: "Aditi Rao", role: "sourcing" }, at: "2026-12-13T06:30:00.000Z" };

const detail = (userId = "usr-aditi", id = PRD) => renderAs(<ProductionOrderDetail id={id} />, userId);
const ready = async (name = "PRD-000001") => screen.findByRole("heading", { name });
const order = async () => (await productionOrderRepo.get(PRD))!;
const po = async () => (await poRepo.get(PO))!;
const outbox = async () => (await outboxRepo.list({ pageSize: 1000 })).items;
const pickOption = async (combo: string, option: string) => {
  fireEvent.pointerDown(await screen.findByRole("combobox", { name: combo }), { button: 0, ctrlKey: false, pointerType: "mouse" });
  const hit = (await screen.findAllByRole("option")).find((o) => o.textContent === option);
  expect(hit, option).toBeDefined();
  fireEvent.click(hit!);
};
const openReport = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Report progress" }));
  await screen.findByRole("dialog");
};
const fill = (v: { in: string; good: string; rejected: string; on?: string }) => {
  if (v.on) fireEvent.change(screen.getByLabelText("Day"), { target: { value: v.on } });
  fireEvent.change(screen.getByLabelText("In"), { target: { value: v.in } });
  fireEvent.change(screen.getByLabelText("Good"), { target: { value: v.good } });
  fireEvent.change(screen.getByLabelText("Rejected"), { target: { value: v.rejected } });
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save report" }));
const stageRow = (label: string) => within(screen.getByRole("table", { name: "Stages" })).getByRole("cell", { name: label }).closest("tr")!;
const freshOrder = () => productionOrderRepo.update(PRD, { reports: [], status: "planned" });

/* ---------------- AC 2/3: roles ---------------- */

describe("edge: who sees the actions (AC 2, 3)", () => {
  it.each(ROLES)("%s (%s): Report progress, Record late reason and Notify only with production.manage", async (userId) => {
    detail(userId);
    await ready();
    await screen.findByRole("table", { name: "Stages" });
    const n = MANAGERS.includes(userId) ? 1 : 0;
    expect(screen.queryAllByRole("button", { name: "Report progress" })).toHaveLength(n);
    expect(screen.queryAllByRole("button", { name: "Record late reason for Stitch" })).toHaveLength(n);
    expect(screen.queryAllByRole("button", { name: "Notify sourcing lead (demo)" })).toHaveLength(n);
  });

  it("auditor: sees facts, the late flag and materials, but no action at all", async () => {
    detail("usr-anil");
    await ready();
    expect(within(stageRow("Stitch")).getByText("Late 1 day")).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Materials supplied by ENZI" })).toBeInTheDocument();
    expect(screen.queryAllByRole("button").filter((b) => /Report|Record|Notify|Change reason/.test(b.textContent ?? ""))).toHaveLength(0);
  });

  it("closed order: no Report progress, no late flag, no notify, even for the founder", async () => {
    detail("usr-sujith", "prd-000004");
    await ready("PRD-000004");
    await screen.findByRole("table", { name: "Stages" });
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Report progress" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Notify sourcing lead/ })).toBeNull();
    expect(screen.queryByText(/^Late \d/)).toBeNull();
  });

  it("the domain refuses a report or late reason from someone without production.manage", async () => {
    const qc: Ctx = { user: { id: "usr-meera", name: "Meera Iyer", role: "qc" }, at: aditi.at };
    expect((await reportStage(PRD, { stage: "stitch", on: TODAY, in: 1, good: 1, rejected: 0 }, qc, TODAY)).ok).toBe(false);
    expect((await lateReason(PRD, "stitch", { reason: "transport" }, qc, TODAY)).ok).toBe(false);
    expect((await order()).reports).toHaveLength(2);
    expect((await order()).lateReasons).toEqual({});
  });
});

/* ---------------- AC 1: facts and stage table ---------------- */

describe("edge: facts and stages (AC 1)", () => {
  it("facts: number, status, style + colour, factory, PO link, tech pack link, fabric by, size ratio", async () => {
    detail();
    await ready();
    expect(screen.getByText("In production")).toBeInTheDocument();
    expect(await screen.findByText("Pace Tee · Ember")).toBeInTheDocument();
    expect(screen.getAllByText("Kavya Apparels Tiruppur").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "PO-IN-000224" })[0]).toHaveAttribute("href", "/buying/purchase-orders/view?id=po-in-000224");
    expect(screen.getByRole("link", { name: /TP-000001 v1/ })).toHaveAttribute("href", "/making/tech-packs/view?id=tp-pace-tee-v1");
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("XS 25 · S 100 · M 175 · L 125 · XL 50 · XXL 25")).toBeInTheDocument();
  });

  it("stage table: numbers per stage, Done, only stitch late, ex-factory row has dashes; WIP totals", async () => {
    detail();
    await ready();
    const cut = stageRow("Cut").textContent!;
    expect(cut).toContain("500");
    expect(cut).toContain("492");
    expect(cut).toContain("Yes");
    expect(within(stageRow("Cut")).queryByText(/^Late \d/)).toBeNull();
    expect(within(stageRow("Stitch")).getByText("Late 1 day")).toBeInTheDocument();
    expect(stageRow("Stitch").textContent).toContain("No");
    expect(within(stageRow("Finish")).queryByText(/^Late \d/)).toBeNull();
    expect(stageRow("Finish").textContent).toBe("Finish30 Dec000No");
    const ex = stageRow("Ex-factory");
    expect(within(ex).getAllByText("—").length).toBeGreaterThanOrEqual(3);
    expect(within(ex).queryByText(/^Late \d/)).toBeNull();
    // WIP = stitch 300 in - 250 good - 10 rejected = 40; cut 0. Rejected = 8 + 10.
    const wip = screen.getByText(/Work in progress:/);
    expect(wip.textContent).toMatch(/Work in progress: 40 pieces · rejected so far: 18/);
  });

  it("due today is not late: stitch due 13 Dec shows no flag, no late reason button, no notify", async () => {
    const o = await order();
    await productionOrderRepo.update(PRD, { plan: { ...o.plan, stitch: TODAY } });
    detail();
    await ready();
    await screen.findByRole("table", { name: "Stages" });
    expect(screen.queryByText(/^Late \d/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Record late reason/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Notify sourcing lead/ })).toBeNull();
    expect((await lateReason(PRD, "stitch", { reason: "transport" }, aditi, TODAY)).ok).toBe(false);
  });

  it("unknown ?id= shows not found; no ?id= asks to choose", async () => {
    params.q = "id=prd-999999";
    const r = renderAs(<ViewPage />, "usr-aditi");
    expect(await screen.findByText("We can't find that production order.")).toBeInTheDocument();
    r.unmount();
    params.q = "";
    renderAs(<ViewPage />, "usr-aditi");
    expect(await screen.findByText("No record was chosen.")).toBeInTheDocument();
  });
});

/* ---------------- AC 2: report progress ---------------- */

describe("edge: Report progress (AC 2)", () => {
  it("good + rejected > in shows the domain message and writes nothing", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    fill({ in: "10", good: "8", rejected: "3" });
    save();
    expect(await screen.findByText("Good plus rejected cannot be more than what went in.")).toBeInTheDocument();
    expect((await order()).reports).toHaveLength(2);
    expect((await order()).history).toHaveLength(3);
  });

  it("boundary: good + rejected = in is accepted", async () => {
    const r = await reportStage(PRD, { stage: "stitch", on: TODAY, in: 10, good: 7, rejected: 3 }, aditi, TODAY);
    expect(r.ok).toBe(true);
    expect((await order()).reports).toHaveLength(3);
  });

  it("next stage in > previous good shows the domain message and writes nothing; exactly the good count is fine", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    fill({ in: "193", good: "0", rejected: "0" }); // 300 + 193 = 493 > 492 good from cut
    save();
    expect(await screen.findByText("Only 492 good pieces came out of cut, so stitch cannot take in 493.")).toBeInTheDocument();
    expect((await order()).reports).toHaveLength(2);
    expect((await reportStage(PRD, { stage: "stitch", on: TODAY, in: 192, good: 0, rejected: 0 }, aditi, TODAY)).ok).toBe(true);
  });

  it("editing a field clears the refusal", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    fill({ in: "5", good: "4", rejected: "3" });
    save();
    await screen.findByText("Good plus rejected cannot be more than what went in.");
    fireEvent.change(screen.getByLabelText("Rejected"), { target: { value: "1" } });
    expect(screen.queryByText("Good plus rejected cannot be more than what went in.")).toBeNull();
  });

  it("a report dated tomorrow is refused; today is accepted", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    expect(screen.getByLabelText("Day")).toHaveAttribute("max", TODAY);
    expect(screen.getByLabelText("Day")).toHaveValue(TODAY);
    fill({ on: "2026-12-14", in: "5", good: "5", rejected: "0" });
    save();
    expect(await screen.findByText("A report cannot be dated in the future.")).toBeInTheDocument();
    expect((await order()).reports).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: TODAY } });
    save();
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The report is saved."));
    expect((await order()).reports).toHaveLength(3);
  });

  it("empty or fractional quantities are refused by the domain", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    save();
    expect(await screen.findByText("Quantities must be whole numbers, zero or more.")).toBeInTheDocument();
    fill({ in: "2.5", good: "2", rejected: "0" });
    save();
    expect(await screen.findByText("Quantities must be whole numbers, zero or more.")).toBeInTheDocument();
    expect((await order()).reports).toHaveLength(2);
  });

  it("first report on a PO in materials-issued moves it to in-production with exactly one PO history line; the second doesn't", async () => {
    await freshOrder();
    const before = await po();
    expect(before.status).toBe("materials-issued");
    detail();
    await openReport();
    fill({ in: "100", good: "100", rejected: "0" });
    save();
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The report is saved."));
    const after = await po();
    expect(after.status).toBe("in-production");
    expect(after.history).toHaveLength(before.history.length + 1);
    expect(after.history.filter((h) => h.text.includes("PRD-000001"))).toHaveLength(1);
    expect((await order()).status).toBe("in-production");

    expect((await reportStage(PRD, { stage: "cut", on: TODAY, in: 50, good: 50, rejected: 0 }, aditi, TODAY)).ok).toBe(true);
    const third = await po();
    expect(third.history).toHaveLength(after.history.length);
    expect((await order()).reports).toHaveLength(2);
  });

  it("first report on a PO still 'sent' saves the report and the toast explains; the PO is untouched", async () => {
    await freshOrder();
    await poRepo.update(PO, { status: "sent" });
    const before = await po();
    detail();
    await openReport();
    fill({ in: "100", good: "100", rejected: "0" });
    save();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^The report is saved, but PO-IN-000224 could not be moved to in-production/)));
    expect((await order()).reports).toHaveLength(1);
    expect((await order()).status).toBe("in-production");
    const after = await po();
    expect(after.status).toBe("sent");
    expect(after.history).toHaveLength(before.history.length);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("a double click on Save report writes one report", async () => {
    detail();
    await openReport();
    await pickOption("Stage", "Stitch");
    fill({ in: "10", good: "10", rejected: "0" });
    const btn = screen.getByRole("button", { name: "Save report" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The report is saved."));
    await new Promise((r) => setTimeout(r, 50));
    expect((await order()).reports).toHaveLength(3);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("two concurrent reports that exceed the cap together: one saved, one refused", async () => {
    // Stitch already took 300 of the 492 good cut pieces; 2 x 100 = 500 > 492.
    const [a, b] = await Promise.all([
      reportStage(PRD, { stage: "stitch", on: TODAY, in: 100, good: 0, rejected: 0 }, aditi, TODAY),
      reportStage(PRD, { stage: "stitch", on: TODAY, in: 100, good: 0, rejected: 0 }, aditi, TODAY),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const refused = [a, b].find((r) => !r.ok);
    expect(refused && !refused.ok && refused.error).toBe("Only 492 good pieces came out of cut, so stitch cannot take in 500.");
    expect((await order()).reports).toHaveLength(3);
  });

  it("two concurrent cut reports above the tolerance cap (500 + 5% = 525): one refused", async () => {
    await freshOrder();
    const [a, b] = await Promise.all([
      reportStage(PRD, { stage: "cut", on: TODAY, in: 300, good: 300, rejected: 0 }, aditi, TODAY),
      reportStage(PRD, { stage: "cut", on: TODAY, in: 226, good: 226, rejected: 0 }, aditi, TODAY),
    ]);
    expect([a.ok, b.ok]).toEqual([true, false]);
    expect(!b.ok && b.error).toBe("Cutting 526 pieces is more than the 525 allowed for this order.");
    expect((await reportStage(PRD, { stage: "cut", on: TODAY, in: 225, good: 225, rejected: 0 }, aditi, TODAY)).ok).toBe(true);
    const p = await po();
    expect(p.history.filter((h) => h.text.includes("PRD-000001"))).toHaveLength(1);
  });

  it("a report on a done stage or a missing order is refused", async () => {
    expect(await reportStage(PRD, { stage: "cut", on: TODAY, in: 1, good: 1, rejected: 0 }, aditi, TODAY)).toEqual({ ok: false, error: "The cut stage is already marked done." });
    expect(await reportStage("prd-999999", { stage: "cut", on: TODAY, in: 1, good: 1, rejected: 0 }, aditi, TODAY)).toEqual({ ok: false, error: "That production order is no longer there." });
  });
});

/* ---------------- AC 3: late reasons and notify ---------------- */

describe("edge: late reason and notify (AC 3)", () => {
  it("late reason only on late rows: only Stitch has the button", async () => {
    detail();
    await ready();
    await screen.findByRole("table", { name: "Stages" });
    expect(screen.getAllByRole("button", { name: /^Record late reason for/ }).map((b) => b.getAttribute("aria-label"))).toEqual(["Record late reason for Stitch"]);
  });

  it("Other needs a note; with a note it saves and the row shows reason + note; the button becomes Change reason", async () => {
    detail();
    fireEvent.click(await screen.findByRole("button", { name: "Record late reason for Stitch" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save reason" }));
    expect(await screen.findByText("Pick the reason first.")).toBeInTheDocument();
    await pickOption("Reason", "Other");
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    expect(await screen.findByText("Say what the reason is when you choose Other.")).toBeInTheDocument();
    expect((await order()).lateReasons).toEqual({});
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "  Power cut  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save reason" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The late reason is recorded."));
    const o = await order();
    expect(o.lateReasons.stitch).toMatchObject({ reason: "other", note: "Power cut", by: "Aditi Rao" });
    expect(o.history.at(-1)!.text).toBe("Late stitch: Other (Power cut)");
    await waitFor(() => expect(within(stageRow("Stitch")).getByText("Other (Power cut)")).toBeInTheDocument());
    expect(within(stageRow("Stitch")).getByRole("button", { name: "Record late reason for Stitch" })).toHaveTextContent("Change reason");
  });

  it("the domain refuses Other without a note, a reason not in LATE_REASONS, and a stage that is not late", async () => {
    expect((await lateReason(PRD, "stitch", { reason: "other", note: "  " }, aditi, TODAY)).ok).toBe(false);
    expect((await lateReason(PRD, "stitch", { reason: "weather" as "other" }, aditi, TODAY)).ok).toBe(false);
    expect((await lateReason(PRD, "cut", { reason: "transport" }, aditi, TODAY)).ok).toBe(false);
    expect((await lateReason(PRD, "exFactory", { reason: "transport" }, aditi, TODAY)).ok).toBe(false);
    expect((await order()).lateReasons).toEqual({});
  });

  it("notify twice the same day (rapid double click, then again) writes one outbox row to the PO owner", async () => {
    detail();
    const btn = await screen.findByRole("button", { name: "Notify sourcing lead (demo)" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Saved a message to Aditi Rao")));
    fireEvent.click(btn);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Aditi Rao was already told today."));
    const rows = await outbox();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ refType: "production-orders", refId: PRD, channel: "email", to: { name: "Aditi Rao", email: "aditi@enzi.example" }, subject: "PRD-000001 is running late" });
    expect(rows[0].text).toContain("Stitch: 1 day late");
    expect(rows[0].link).toMatch(/\/making\/production-orders\/view\/?\?id=prd-000001$/);
  });

  it("the next local day (00:01 IST, still the previous day in UTC) writes a fresh row", async () => {
    const r = detail();
    fireEvent.click(await screen.findByRole("button", { name: "Notify sourcing lead (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Saved a message")));
    r.unmount();
    vi.setSystemTime(new Date("2026-12-13T18:31:00Z")); // 00:01 IST on 14 Dec
    detail();
    fireEvent.click(await screen.findByRole("button", { name: "Notify sourcing lead (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(toast).toHaveBeenLastCalledWith(expect.stringContaining("Saved a message to Aditi Rao"));
    expect(await outbox()).toHaveLength(2);
  });

  it("notify target: PO owner unknown -> first active sourcing user", async () => {
    await poRepo.update(PO, { ownerId: "usr-ghost" });
    detail("usr-sujith");
    fireEvent.click(await screen.findByRole("button", { name: "Notify sourcing lead (demo)" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Saved a message to Aditi Rao")));
    expect((await outbox())[0].to.email).toBe("aditi@enzi.example");
  });

  it("notify target: PO owner inactive (the only sourcing user) -> the founder", async () => {
    const owner = users.find((u) => u.id === "usr-aditi")!;
    owner.status = "inactive";
    try {
      detail("usr-sujith");
      fireEvent.click(await screen.findByRole("button", { name: "Notify sourcing lead (demo)" }));
      await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Saved a message to Sujith")));
      const rows = await outbox();
      expect(rows).toHaveLength(1);
      expect(rows[0].to).toMatchObject({ name: "Sujith", email: "sujith@enzi.example" });
    } finally {
      owner.status = "active";
    }
  });
});

/* ---------------- AC 4: late ex-factory ---------------- */

describe("edge: late ex-factory (AC 4)", () => {
  it("links to the PO for the late reason and penalty, and shows the PO's reason when there is one", async () => {
    const o = await order();
    await productionOrderRepo.update(PRD, { plan: { ...o.plan, exFactory: "2026-12-12" } });
    await poRepo.update(PO, { late: { reason: "material-delay", at: aditi.at, by: "Aditi Rao" } });
    detail();
    const card = await screen.findByRole("heading", { name: "Ex-factory is late" });
    const box = card.parentElement!;
    expect(within(box).getByRole("link", { name: "PO-IN-000224" })).toHaveAttribute("href", "/buying/purchase-orders/view?id=po-in-000224");
    expect(box.textContent).toMatch(/penalty debit note/);
    expect(box.textContent).toContain("Reason there: Material delay.");
    expect(within(stageRow("Ex-factory")).getByText("Late 1 day")).toBeInTheDocument();
  });

  it("ex-factory due today: no late card", async () => {
    const o = await order();
    await productionOrderRepo.update(PRD, { plan: { ...o.plan, exFactory: TODAY } });
    detail();
    await ready();
    await screen.findByRole("table", { name: "Stages" });
    expect(screen.queryByRole("heading", { name: "Ex-factory is late" })).toBeNull();
  });
});

/* ---------------- AC 5: materials ---------------- */

describe("edge: materials panel (AC 5)", () => {
  const atKavya = (sku: string) => materialSeed.filter((m) => m.locationId === "loc-kavya" && m.state === "ready" && m.skuId === sku).reduce((s, m) => s + m.qty, 0);

  it("prd-000001: required, issued, still to issue match the PO; stock matches the material seed at loc-kavya", async () => {
    detail();
    const table = await screen.findByRole("table", { name: "Materials supplied by ENZI" });
    const p = await po();
    expect((p.components ?? []).map((c) => c.materialId)).toEqual(["mat-jer-ember", "mat-lbl-wov-main"]);
    await waitFor(() => expect(within(table).getAllByRole("row")[1].textContent).toContain(`${atKavya("mat-jer-ember")} kg`));
    const [, jersey, labels] = within(table).getAllByRole("row");
    // 500 pcs x 0.22 kg = 110 kg required; 60 issued; 50 to issue; 60 kg at the factory.
    expect(within(jersey).getAllByRole("cell").slice(1).map((c) => c.textContent)).toEqual(["110 kg", "60 kg", "50 kg", `${atKavya("mat-jer-ember")} kg`]);
    expect(within(labels).getAllByRole("cell").slice(1).map((c) => c.textContent)).toEqual(["500 pcs", "500 pcs", "0 pcs", `${atKavya("mat-lbl-wov-main")} pcs`]);
    expect(atKavya("mat-jer-ember")).toBe(60);
  });

  it("a factory without a location shows — for stock", async () => {
    await supplierRepo.update("sup-kavya", { locationId: undefined });
    detail();
    const table = await screen.findByRole("table", { name: "Materials supplied by ENZI" });
    await waitFor(() => expect(within(table).getAllByRole("row")[1].textContent).toContain("110 kg"));
    for (const row of within(table).getAllByRole("row").slice(1)) expect(within(row).getAllByRole("cell").at(-1)!.textContent).toBe("—");
  });

  it("factory-bought fabric with no components shows the sentence, not a table", async () => {
    await poRepo.update(PO, { components: [] });
    await productionOrderRepo.update(PRD, { fabricBy: "factory" });
    detail();
    expect(await screen.findByText("The factory buys the fabric, so ENZI issues nothing.")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Materials supplied by ENZI" })).toBeNull();
  });
});

/* ---------------- AC 6: history ---------------- */

describe("edge: history (AC 6)", () => {
  it("newest first, and a new report lands on top", async () => {
    detail();
    await ready();
    const text = () => document.body.textContent ?? "";
    const pos = (s: string) => text().indexOf(s);
    await waitFor(() => expect(pos("planned production PRD-000001")).toBeGreaterThan(-1));
    expect(pos("reported stitch: 250 good")).toBeLessThan(pos("reported cut: 492 good"));
    expect(pos("reported cut: 492 good")).toBeLessThan(pos("planned production PRD-000001"));
    await openReport();
    await pickOption("Stage", "Stitch");
    fill({ in: "10", good: "9", rejected: "1" });
    save();
    await waitFor(() => expect(pos("reported stitch: 9 good, 1 rejected of 10")).toBeGreaterThan(-1));
    expect(pos("reported stitch: 9 good, 1 rejected of 10")).toBeLessThan(pos("reported stitch: 250 good"));
  });
});

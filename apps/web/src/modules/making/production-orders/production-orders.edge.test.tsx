// S5.11 edges: production orders list (Making home), Plan production form, roles, refusals, concurrency, late/factory filters.
import { configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createProductionOrder, defaultPlan, piecesFromRatio, type NewProductionOrderInput } from "@enzi/domain/production/order";
import type { Ctx } from "@enzi/domain/procurement/requisition";
import users from "@/src/data/seed/users.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";

import NewProductionOrderPage from "@/app/(console)/making/production-orders/new/page";
import { techPackRepo } from "../tech-packs/data";
import { productionOrderRepo } from "./data";
import { ProductionOrderForm } from "./form";
import { ProductionOrderList } from "./list";

const push = vi.hoisted(() => vi.fn());
const params = vi.hoisted(() => ({ q: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams(params.q) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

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
  params.q = "";
  push.mockClear();
  // 12:00 IST on 13 Dec 2026.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T06:30:00Z") });
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => vi.useRealTimers());

const P222 = "po-in-000222";
const L222 = "po-in-000222-l1";
const ROLES = users.map((u) => [u.id, u.role] as const);
const MANAGERS = ["usr-sujith", "usr-aditi"];
const orders = async () => (await productionOrderRepo.list({ pageSize: 1000 })).items;
const planForm = (userId = "usr-aditi") => renderAs(<ProductionOrderForm po={P222} line={L222} />, userId);
const openOptions = async (name: string) => {
  fireEvent.pointerDown(await screen.findByRole("combobox", { name }), { button: 0, ctrlKey: false, pointerType: "mouse" });
  return screen.findAllByRole("option");
};
const pickOption = async (combo: string, option: string | RegExp) => {
  const opts = await openOptions(combo);
  const hit = opts.find((o) => (typeof option === "string" ? o.textContent === option : option.test(o.textContent ?? "")));
  expect(hit, String(option)).toBeDefined();
  fireEvent.click(hit!);
};
const setParts = (parts: Record<string, string>) => {
  for (const [size, v] of Object.entries(parts)) fireEvent.change(screen.getByLabelText(`${size} parts`), { target: { value: v } });
};
const saveButton = () => screen.getByRole("button", { name: "Plan production" });
const orderLinks = () => screen.queryAllByRole("link", { name: /^PRD-\d{6}$/ }).map((a) => a.textContent);

/* ---------------- AC 3: roles ---------------- */

describe("edge: who may plan production (AC 3)", () => {
  it.each(ROLES)("list: %s (%s) sees Plan production only with production.manage", async (userId) => {
    renderAs(<ProductionOrderList />, userId);
    await screen.findByRole("link", { name: "PRD-000001" });
    const link = screen.queryByRole("link", { name: /Plan production/ });
    if (MANAGERS.includes(userId)) expect(link).toHaveAttribute("href", "/making/production-orders/new");
    else expect(link).toBeNull();
  });

  it.each(ROLES.filter(([id]) => !MANAGERS.includes(id)))("form: %s (%s) gets the view-only page and no save button", async (userId) => {
    planForm(userId);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan production" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to production" })).toHaveAttribute("href", "/making");
  });

  it("the founder can open the form and plan", async () => {
    planForm("usr-sujith");
    expect(await screen.findByText(/TP-000001 v1, approved/)).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it("auditor: list is read-only (orders listed, no Plan production) and the form never saves", async () => {
    const r = renderAs(<ProductionOrderList />, "usr-anil");
    expect(await screen.findByRole("heading", { level: 1, name: "4 production orders, 1 late" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Plan production/ })).toBeNull();
    r.unmount();
    planForm("usr-anil");
    await screen.findByText("You can view this but not change it.");
    expect(await orders()).toHaveLength(4);
  });
});

/* ---------------- AC 1: list ---------------- */

describe("edge: Making home list (AC 1)", () => {
  it("each row links to /making/production-orders/view?id= and shows style + colour, factory, PO, status, WIP and ex-factory", async () => {
    renderAs(<ProductionOrderList />);
    const row4 = (await screen.findByRole("link", { name: "PRD-000004" })).closest("tr")!;
    expect(within(row4).getByRole("link", { name: "PRD-000004" })).toHaveAttribute("href", "/making/production-orders/view?id=prd-000004");
    expect(row4.textContent).toContain("Pace Tee Ember");
    expect(row4.textContent).toContain("Lanka Knit Works Colombo");
    expect(row4.textContent).toContain("PO-SG-000011");
    expect(row4.textContent).toContain("Closed");
    expect(row4.textContent).toContain("402/400/2");
    expect(within(row4).queryByText("Late")).toBeNull();
    const row2 = screen.getByRole("link", { name: "PRD-000002" }).closest("tr")!;
    expect(row2.textContent).toContain("PO-IN-000223");
    expect(row2.textContent).toContain("Kavya Apparels Tiruppur");
    expect(within(row2).queryByText("Late")).toBeNull();
    expect(orderLinks()).toEqual(["PRD-000004", "PRD-000003", "PRD-000002", "PRD-000001"]);
  });

  it("late only (13 Dec 2026, IST) shows prd-000001 alone", async () => {
    renderAs(<ProductionOrderList />);
    await screen.findByRole("link", { name: "PRD-000004" });
    fireEvent.click(screen.getByRole("radio", { name: "Late only" }));
    await waitFor(() => expect(orderLinks()).toEqual(["PRD-000001"]));
    fireEvent.click(screen.getByRole("radio", { name: "All orders" }));
    await waitFor(() => expect(orderLinks()).toHaveLength(4));
  });

  it("boundary: 23:59 IST on 12 Dec nothing is late; 00:01 IST on 13 Dec (still 12 Dec in UTC) prd-000001 is", async () => {
    vi.setSystemTime(new Date("2026-12-12T18:29:00Z"));
    const r = renderAs(<ProductionOrderList />);
    expect(await screen.findByRole("heading", { level: 1, name: "4 production orders, 0 late" })).toBeInTheDocument();
    expect(screen.queryByText("Late")).toBeNull();
    r.unmount();
    vi.setSystemTime(new Date("2026-12-12T18:31:00Z"));
    renderAs(<ProductionOrderList />);
    expect(await screen.findByRole("heading", { level: 1, name: "4 production orders, 1 late" })).toBeInTheDocument();
  });

  it("factory filter offers each factory once; Lanka shows only prd-000004; Lanka + late only is empty", async () => {
    renderAs(<ProductionOrderList />);
    await screen.findByRole("link", { name: "PRD-000001" });
    const opts = (await openOptions("Factory")).map((o) => o.textContent);
    expect(opts).toEqual(["All factories", "Kavya Apparels Tiruppur", "Lanka Knit Works Colombo"]);
    fireEvent.click(screen.getByRole("option", { name: "Lanka Knit Works Colombo" }));
    await waitFor(() => expect(orderLinks()).toEqual(["PRD-000004"]));
    fireEvent.click(screen.getByRole("radio", { name: "Late only" }));
    expect(await screen.findByText("No production order matches.")).toBeInTheDocument();
    await pickOption("Factory", "Kavya Apparels Tiruppur");
    await waitFor(() => expect(orderLinks()).toEqual(["PRD-000001"]));
  });

  it("empty store: says there is no order yet and counts 0", async () => {
    for (const o of await orders()) await productionOrderRepo.remove(o.id);
    renderAs(<ProductionOrderList />);
    expect(await screen.findByRole("heading", { level: 1, name: "0 production orders, 0 late" })).toBeInTheDocument();
    expect(await screen.findByText("No production order yet.")).toBeInTheDocument();
  });
});

/* ---------------- AC 2: Plan production ---------------- */

describe("edge: Plan production form (AC 2)", () => {
  it("the line picker lists only job-work lines in a plannable state without an order: PO-IN-000222 alone", async () => {
    renderAs(<ProductionOrderForm />);
    const opts = (await openOptions("Job-work order line")).map((o) => o.textContent ?? "");
    expect(opts).toHaveLength(1);
    expect(opts[0]).toMatch(/^PO-IN-000222 · .* · 1200 pcs$/);
  });

  it("with every line planned the picker gives way to an empty state", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    fireEvent.click(saveButton());
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    renderAs(<ProductionOrderForm />);
    expect(await screen.findByText("No job-work line is waiting to be planned.")).toBeInTheDocument();
  });

  it("deep link ?po=&line= preselects the line; an unknown line shows nothing to save", async () => {
    params.q = `po=${P222}&line=${L222}`;
    const r = renderAs(<NewProductionOrderPage />);
    expect(await screen.findByText(/TP-000001 v1, approved/)).toBeInTheDocument();
    expect(screen.getByText("Pace Tee · Ember")).toBeInTheDocument();
    expect(screen.getByText("Kavya Apparels Tiruppur")).toBeInTheDocument();
    r.unmount();
    params.q = "po=po-in-000223&line=po-in-000223-l1";
    renderAs(<NewProductionOrderPage />);
    await screen.findByRole("combobox", { name: "Job-work order line" });
    expect(screen.queryByRole("button", { name: "Plan production" })).toBeNull();
  });

  it("T&A defaults to defaultPlan(line due) and fabric defaults to ENZI on a PO with components", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    const d = defaultPlan("2027-01-05");
    for (const [label, v] of [["Cut", d.cut], ["Stitch", d.stitch], ["Finish", d.finish], ["Pack", d.pack], ["Final inspection", d.final], ["Ex-factory", d.exFactory]] as const) {
      expect(screen.getByLabelText(label), label).toHaveValue(v);
    }
    expect(screen.getByRole("combobox", { name: "Who supplies the fabric" }).textContent).toBe("ENZI supplies the fabric");
  });

  it("ratio 0:1:2:2:1:0 on 222 gives exact pieces (S 200, M 400, L 400, XL 200) summing to 1200, and saves them", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    setParts({ XS: "0", S: "1", M: "2", L: "2", XL: "1", XXL: "0" });
    expect(screen.getByText(/of 1200/).textContent).toBe("Total 1200 of 1200");
    fireEvent.click(saveButton());
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    const made = (await orders()).find((o) => o.poId === P222)!;
    expect(push).toHaveBeenCalledWith(`/making/production-orders/view?id=${made.id}`);
    expect(made.sizeRatio).toEqual([
      { size: "XS", qty: 0 },
      { size: "S", qty: 200 },
      { size: "M", qty: 400 },
      { size: "L", qty: 400 },
      { size: "XL", qty: 200 },
      { size: "XXL", qty: 0 },
    ]);
    expect(made).toMatchObject({ number: "PRD-000005", status: "planned", techPackId: "tp-pace-tee-v1", techPackVersion: 1, fabricBy: "enzi", reports: [] });
  });

  it("an uneven split still sums to the line qty (largest remainder)", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    setParts({ XS: "1", S: "1", M: "1", L: "1", XL: "1", XXL: "2" });
    expect(screen.getByText(/of 1200/).textContent).toBe("Total 1200 of 1200");
  });

  it("all-zero parts are refused inline and save writes nothing", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    setParts({ XS: "0", S: "0", M: "0", L: "0", XL: "0", XXL: "0" });
    expect(screen.getAllByText("Give at least one size some parts.").length).toBeGreaterThan(0);
    expect(screen.getByText(/of 1200/).textContent).toBe("Total 0 of 1200");
    fireEvent.click(saveButton());
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    expect(await orders()).toHaveLength(4);
  });

  it("negative or non-numeric parts are refused", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    setParts({ M: "-1" });
    expect(screen.getAllByText("Parts cannot be negative.").length).toBeGreaterThan(0);
    setParts({ M: "abc" });
    expect(screen.getAllByText("Parts cannot be negative.").length).toBeGreaterThan(0);
    fireEvent.click(saveButton());
    await new Promise((r) => setTimeout(r, 50));
    expect(await orders()).toHaveLength(4);
  });

  it("an unreal T&A date shows the problem and blocks the save", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    fireEvent.change(screen.getByLabelText("Stitch"), { target: { value: "2027-02-30" } });
    expect((await screen.findAllByText("Stitch date is not a real date.")).length).toBeGreaterThan(0);
    fireEvent.click(saveButton());
    await new Promise((r) => setTimeout(r, 50));
    expect(push).not.toHaveBeenCalled();
    expect(await orders()).toHaveLength(4);
  });

  it("out-of-order T&A (ex-factory before final) shows the problem and blocks the save; editing clears the save error; fixing it saves", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    fireEvent.change(screen.getByLabelText("Ex-factory"), { target: { value: "2027-01-02" } });
    expect((await screen.findAllByText("Final inspection cannot be after ex-factory.")).length).toBeGreaterThan(0);
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getAllByText("Final inspection cannot be after ex-factory.").length).toBeGreaterThan(1));
    expect(await orders()).toHaveLength(4);
    // Editing clears the save refusal at once; with the plan fixed no copy of the message remains.
    fireEvent.change(screen.getByLabelText("Ex-factory"), { target: { value: "2027-01-03" } });
    await waitFor(() => expect(screen.queryByText("Final inspection cannot be after ex-factory.")).toBeNull());
    fireEvent.click(saveButton());
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect((await orders()).find((o) => o.poId === P222)?.plan.exFactory).toBe("2027-01-03");
  });

  it("a style with no approved tech pack says so and the domain refusal is shown on save", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { status: "superseded" });
    planForm();
    expect(await screen.findByText("No approved version yet")).toBeInTheDocument();
    expect(screen.getByText("Needs an approved tech pack")).toBeInTheDocument();
    fireEvent.click(saveButton());
    expect(await screen.findByText("The tech pack has to be approved first.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(await orders()).toHaveLength(4);
  });

  it("fabric by the factory on a PO with components is refused with the domain sentence", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    await pickOption("Who supplies the fabric", "The factory buys the fabric");
    fireEvent.click(saveButton());
    expect(await screen.findByText(/^The factory buys the fabric, but this order lists materials ENZI supplies/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(await orders()).toHaveLength(4);
  });

  it("a triple click saves exactly one order", async () => {
    planForm();
    await screen.findByText(/TP-000001 v1, approved/);
    fireEvent.click(saveButton());
    fireEvent.click(saveButton());
    fireEvent.click(saveButton());
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(push).toHaveBeenCalledTimes(1);
    expect((await orders()).filter((o) => o.poId === P222)).toHaveLength(1);
  });

  it("two tabs saving the same line at once: one order, the other tab shows the refusal", async () => {
    const tabA = planForm();
    const tabB = planForm();
    await within(tabA.container).findByText(/TP-000001 v1, approved/);
    await within(tabB.container).findByText(/TP-000001 v1, approved/);
    fireEvent.click(within(tabA.container).getByRole("button", { name: "Plan production" }));
    fireEvent.click(within(tabB.container).getByRole("button", { name: "Plan production" }));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(await within(tabB.container).findByText("This line already has a production order.")).toBeInTheDocument();
    expect((await orders()).filter((o) => o.poId === P222)).toHaveLength(1);
    expect(await orders()).toHaveLength(5);
  });
});

/* ---------------- domain refusals the form cannot reach ---------------- */

describe("edge: size ratio outside the style (domain)", () => {
  const ctx: Ctx = { user: users.find((u) => u.id === "usr-aditi") as unknown as Ctx["user"], at: "2026-12-13T06:30:00.000Z" };
  const input = (over: Partial<NewProductionOrderInput>): NewProductionOrderInput => ({
    po: { id: P222, number: "PO-IN-000222", kind: "job-work", status: "sent", lines: [{ id: L222, qty: 1200 } as never], components: [{ materialId: "mat-jer-ember", qtyPerUnit: 0.2, uom: "kg" }] },
    poLineId: L222,
    material: { kind: "garment", styleCode: "base-layer", colourCode: "ember" },
    style: { id: "sty-base-layer", code: "base-layer", sizes: ["XS", "S", "M", "L", "XL"] },
    techPack: { id: "tp-x", version: 1, status: "approved" },
    bulkSampleApproved: true,
    fabricBy: "enzi",
    sizeRatio: [{ size: "M", qty: 1200 }],
    plan: defaultPlan("2027-01-05"),
    existing: [],
    ...over,
  });

  it("piecesFromRatio refuses a size the style does not have", () => {
    expect(piecesFromRatio([{ size: "XXL", parts: 1 }], 1200, ["XS", "S", "M", "L", "XL"])).toEqual({ ok: false, error: "Size XXL is not one of this style's sizes." });
  });

  it("createProductionOrder refuses an XXL row on a style without XXL, and accepts the same total without it", () => {
    expect(createProductionOrder(input({ sizeRatio: [{ size: "M", qty: 600 }, { size: "XXL", qty: 600 }] }), ctx)).toEqual({ ok: false, error: "Size XXL is not one of this style's sizes." });
    expect(createProductionOrder(input({}), ctx).ok).toBe(true);
  });

  it("sizes one off the line qty are refused on both sides", () => {
    for (const qty of [1199, 1201]) {
      expect(createProductionOrder(input({ sizeRatio: [{ size: "M", qty }] }), ctx)).toEqual({ ok: false, error: `The sizes add up to ${qty}, but the order line is for 1200.` });
    }
  });
});

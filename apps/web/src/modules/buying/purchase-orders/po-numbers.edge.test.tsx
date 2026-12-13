import { configure, fireEvent, screen, waitFor } from "@testing-library/react";
import { toast } from "@enzi/ui";
import type { EntityInput, ListQuery, Repository } from "@enzi/domain";
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/src/data/seed/buying/purchase-orders.json";
import { QuoteCompare } from "../quotes/compare";
import { quoteRepo } from "../quotes/data";
import { poRepo } from "./data";
import { PurchaseOrderDetail } from "./po-detail";
import { PurchaseOrderForm } from "./po-form";
import { PO_212, renderAs } from "./test-utils";

/* S4.2.10 edge cases: PO numbers (new order, duplicate, quote award) are taken from the repository at save time. */

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

/** Entity keys whose list query is still loading when Save is pressed: the "submit before the list loaded" race, for real. */
const stalled = vi.hoisted(() => new Set<string>());
vi.mock("@/src/data/entity-hooks", async (orig) => {
  const real = await orig<typeof import("@/src/data/entity-hooks")>();
  const { useQuery } = await import("@tanstack/react-query");
  return {
    createEntityHooks: <T extends { id: string }>(key: string, repo: Repository<T>) => ({
      ...real.createEntityHooks(key, repo),
      useList: (query: ListQuery = {}) =>
        useQuery({
          queryKey: [key, "list", query],
          // A stalled list answers only after 1.5 s, long after the test has pressed Save.
          queryFn: async () => (stalled.has(key) && (await new Promise((r) => setTimeout(r, 1500))), repo.list(query)),
        }),
    }),
  };
});

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => {
  localStorage.clear();
  stalled.clear();
  push.mockClear();
  vi.mocked(toast).mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => vi.useRealTimers());

const SEED_NUMBERS = new Set(seed.map((p) => p.number));
const allPos = async () => (await poRepo.list({ pageSize: 10_000 })).items;
const created = async () => (await allPos()).filter((p) => !seed.some((s) => s.id === p.id));
const numbersUnique = async () => {
  const n = (await allPos()).map((p) => p.number);
  expect(new Set(n).size).toBe(n.length);
};
/** Adds an order straight to the repository, behind the back of any loaded query (another tab, another user). */
const addBehindTheBack = async (number: string, companyId = "co-in") => {
  const base = (await poRepo.get(PO_212))!;
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = base;
  return poRepo.create({ ...rest, number, companyId } as EntityInput<PurchaseOrder>);
};

const pick = async (combo: HTMLElement, option: RegExp) => {
  fireEvent.pointerDown(combo, { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
async function fillNewOrder() {
  await pick(await screen.findByRole("combobox", { name: "Supplier" }), /^Shree Textiles Surat/);
  await pick(screen.getByRole("combobox", { name: "Deliver to" }), /^Kavya Apparels Tiruppur/);
  await pick(screen.getByRole("combobox", { name: "Material, line 1" }), /FAB-JER-EMB/);
  fireEvent.change(screen.getByLabelText("Quantity, line 1"), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText("Rate, line 1"), { target: { value: "300" } });
  fireEvent.change(screen.getByLabelText("Due date, line 1"), { target: { value: "2026-12-30" } });
}
const duplicateOf = async (id: string) => {
  renderAs(<PurchaseOrderDetail id={id} />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.pointerDown(screen.getByRole("button", { name: "More" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
  await waitFor(async () => expect(await created()).toHaveLength(1));
  return (await created())[0];
};

describe("edge: new PO form numbers at save time", () => {
  it("the order list is still loading: the saved number is still past the seed (PO-IN-000226), not PO-IN-000001", async () => {
    stalled.add("purchase-orders");
    renderAs(<PurchaseOrderForm />);
    await fillNewOrder();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [po] = await created();
    expect(po.number).toBe("PO-IN-000226");
    expect(SEED_NUMBERS.has(po.number)).toBe(false);
    await numbersUnique();
  });

  it("an order added after the form loaded is seen: the next number follows it", async () => {
    renderAs(<PurchaseOrderForm />);
    await fillNewOrder();
    await addBehindTheBack("PO-IN-000400");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const mine = (await created()).find((p) => p.number !== "PO-IN-000400")!;
    expect(mine.number).toBe("PO-IN-000401");
  });

  it("gaps are not filled and foreign prefixes are ignored: PO-IN-000900 next to PO-SG-005000 and PO-INX-007000 gives PO-IN-000901", async () => {
    await addBehindTheBack("PO-IN-000900");
    await addBehindTheBack("PO-SG-005000", "co-sg");
    await addBehindTheBack("PO-INX-007000");
    renderAs(<PurchaseOrderForm />);
    await fillNewOrder();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const mine = (await created()).filter((p) => !["PO-IN-000900", "PO-SG-005000", "PO-INX-007000"].includes(p.number));
    expect(mine.map((p) => p.number)).toEqual(["PO-IN-000901"]);
  });

  it("two saves at once: a double click 50 ms apart while the save-time read takes 150 ms never shares a number", async () => {
    renderAs(<PurchaseOrderForm />);
    await fillNewOrder();
    const save = screen.getByRole("button", { name: "Save draft" });
    const real = poRepo.list.bind(poRepo);
    const spy = vi.spyOn(poRepo, "list").mockImplementation(async (q?: ListQuery) => {
      const page = await real(q); // read now, answer late: a remote store
      await new Promise((r) => setTimeout(r, 150));
      return page;
    });
    try {
      fireEvent.click(save);
      await new Promise((r) => setTimeout(r, 50));
      fireEvent.click(save);
      await waitFor(() => expect(push).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 400));
    } finally {
      spy.mockRestore();
    }
    // Either the second click is ignored (one record) or each record gets its own number; never a shared number.
    expect((await created()).length).toBeGreaterThanOrEqual(1);
    await numbersUnique();
  });

  it("a second click one task later (a human double click) never shares a number", async () => {
    renderAs(<PurchaseOrderForm />);
    await fillNewOrder();
    const save = screen.getByRole("button", { name: "Save draft" });
    fireEvent.click(save);
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(save);
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 100));
    await numbersUnique();
  });
});

describe("edge: PO duplicate numbers at save time", () => {
  it("the order list is still loading: the copy of PO-IN-000212 is PO-IN-000226, unique against the seed", async () => {
    stalled.add("purchase-orders");
    const copy = await duplicateOf(PO_212);
    expect(copy.number).toBe("PO-IN-000226");
    await numbersUnique();
  });

  it("a Singapore order copies into the PO-SG series and ignores PO-IN numbers", async () => {
    stalled.add("purchase-orders");
    const copy = await duplicateOf("po-sg-000010");
    // Spec update (S5.11): the seed now holds PO-SG-000011 (Lanka job-work), so the next Singapore number is 000012.
    expect(copy).toMatchObject({ companyId: "co-sg", number: "PO-SG-000012" });
    await numbersUnique();
  });

  it("an order added after the page loaded is seen by the copy", async () => {
    renderAs(<PurchaseOrderDetail id={PO_212} />);
    await screen.findByRole("heading", { level: 1 });
    await addBehindTheBack("PO-IN-000500");
    fireEvent.pointerDown(screen.getByRole("button", { name: "More" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
    await waitFor(async () => expect(await created()).toHaveLength(2));
    expect((await created()).map((p) => p.number).sort()).toEqual(["PO-IN-000500", "PO-IN-000501"]);
  });
});

describe("edge: quote-to-PO numbers at save time", () => {
  const NAVY = "French terry 280 gsm · Navy";
  const CHARCOAL = "French terry 280 gsm · Charcoal";
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T09:00:00Z") }));

  it("the order list is still loading: two awarded suppliers get PO-IN-000226 and PO-IN-000227", async () => {
    stalled.add("purchase-orders");
    renderAs(<QuoteCompare id="rfq-001" />, "usr-aditi");
    await screen.findByRole("radio", { name: `Award ${NAVY} to Shree Textiles Surat` });
    fireEvent.click(screen.getByRole("radio", { name: `Award ${NAVY} to Shree Textiles Surat` }));
    fireEvent.click(screen.getByRole("radio", { name: `Award ${CHARCOAL} to Bursa Dokuma Mills` }));
    fireEvent.click(screen.getByRole("button", { name: "Award" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("2 draft purchase orders are ready")));
    const poIds = (await quoteRepo.get("rfq-001"))!.poIds!;
    const numbers = (await allPos()).filter((p) => poIds.includes(p.id)).map((p) => p.number).sort();
    expect(numbers).toEqual(["PO-IN-000226", "PO-IN-000227"]);
    await numbersUnique();
  });

  it("an order added after the page loaded is seen by the award", async () => {
    renderAs(<QuoteCompare id="rfq-001" />, "usr-aditi");
    await screen.findByRole("radio", { name: `Award ${NAVY} to Bursa Dokuma Mills` });
    await addBehindTheBack("PO-IN-000700");
    fireEvent.click(screen.getByRole("button", { name: "Award" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("1 draft purchase order is ready")));
    const [id] = (await quoteRepo.get("rfq-001"))!.poIds!;
    expect((await poRepo.get(id))!.number).toBe("PO-IN-000701");
  });
});

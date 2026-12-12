// Run with TZ=Asia/Kolkata: the form takes "today" from the local clock.
import { WEB_LOCATION_ID, WEB_OWNER_ID } from "@enzi/domain/sales/order";
import { similarInStock } from "@enzi/domain/sales/similar";
import { balances, saleOut, sellable } from "@enzi/domain/stock/ledger";
import { formatINR } from "@enzi/ui";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { styleRepo } from "@/src/modules/stock/styles/data";
import { OrderForm } from "./order-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const clock = (iso: string) => {
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
};
beforeEach(() => {
  localStorage.clear();
  clock("2026-12-12T09:00:00Z"); // 14:30 IST
});
afterEach(() => vi.useRealTimers());

const GUEST = "9800099999";
const MEMBER = "9800010004";
const SOLD = "Sold out. Similar:";
const EMBER_M = "sku-pace-tee-ember-m";
const BONE_M = "sku-pace-tee-bone-m";
const CHARCOAL_M = "sku-pace-tee-charcoal-m";
const DRIFT_M = "sku-drift-crew-stone-m";

const all = async () => (await ledgerRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items;
const online = async (skuId: string) => sellable(await all(), skuId, WEB_LOCATION_ID, { channel: "online", ownerId: WEB_OWNER_ID });
const sellOut = async (...skuIds: string[]) => {
  for (const skuId of skuIds) {
    const rows = balances(await all(), { skuId, locationId: WEB_LOCATION_ID, state: "ready" }).filter((r) => r.qty > 0);
    if (rows.length === 0) continue;
    await ledgerRepo.append(rows.map((r) => saleOut({ skuId, locationId: WEB_LOCATION_ID, ...(r.binId !== undefined ? { binId: r.binId } : {}), ...(r.lotId ? { lotId: r.lotId } : {}), ownerId: r.ownerId, at: new Date().toISOString(), by: "test", refId: "t-out", qty: r.qty })));
  }
};
const pick = async (label: string, option: RegExp | string, index = 0) => {
  fireEvent.keyDown((await screen.findAllByRole("combobox", { name: label }))[index], { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = async (label: string, value: string, index = 0) => fireEvent.change((await screen.findAllByLabelText(label))[index], { target: { value } });
const line = async (style: string, colour: string, size: string, i = 0) => {
  await pick("Style", style, i);
  await pick("Colour", colour, i);
  await pick("Size", size, i);
};
const optionButtons = () => screen.queryAllByRole("button").filter((b) => / · .+ · [A-Z]+, /.test(b.textContent ?? ""));
const labels = () => optionButtons().map((b) => b.textContent);
const totalText = () => screen.getByText(/^Order total/).textContent ?? "";

describe("Order form - similar items on a sold-out line", () => {
  it("preconditions: the seed has the neighbours of Pace Tee Ember M in stock online", async () => {
    for (const id of [BONE_M, CHARCOAL_M, DRIFT_M]) expect(await online(id)).toBeGreaterThan(0);
  });

  it("shows exactly the domain's top 3 for a guest, in order, priced at MRP, with no undefined/NaN", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Customer mobile number", GUEST);
    await line("Pace Tee", "Ember", "M");
    expect(await screen.findByText(SOLD)).toBeInTheDocument();
    expect(labels()).toEqual([`Pace Tee · Bone · M, ${formatINR(2499)}`, `Pace Tee · Charcoal · M, ${formatINR(2499)}`, `Drift Crew · Stone · M, ${formatINR(3799)}`]);
    const styles = (await styleRepo.list({ pageSize: 1000 })).items.filter((s) => s.status === "active");
    const expected = similarInStock(EMBER_M, styles, await all(), WEB_LOCATION_ID, { ownerId: WEB_OWNER_ID, today: "2026-12-12" }).map((o) => `${o.style.name} · ${o.sku.colour.name} · ${o.sku.size}`);
    expect(labels().map((l) => l!.split(",")[0])).toEqual(expected);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("a member sees the member price where the style has one, MRP otherwise", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Customer mobile number", MEMBER);
    await screen.findByText(/member: member prices apply/);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    expect(labels()).toEqual([`Pace Tee · Bone · M, ${formatINR(2299)}`, `Pace Tee · Charcoal · M, ${formatINR(2299)}`, `Drift Crew · Stone · M, ${formatINR(3799)}`]);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("swap keeps qty 3 and re-prices with buy 2 get 1 on the new colour", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Quantity", "3");
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    fireEvent.click(screen.getByRole("button", { name: /^Pace Tee · Bone · M, / }));
    await waitFor(() => expect(screen.queryByText(SOLD)).not.toBeInTheDocument());
    expect(screen.getByLabelText("Quantity")).toHaveValue(3);
    expect(screen.getByRole("combobox", { name: "Colour" })).toHaveTextContent("Bone");
    expect(screen.getByRole("combobox", { name: "Size" })).toHaveTextContent("M");
    expect(totalText()).toContain(`Order total ${formatINR(4998)}`);
    expect(totalText()).toContain(`you save ${formatINR(2499)}`);
  });

  it("swap to another style keeps qty and re-prices with ENZI10", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Offer code", "ENZI10");
    await type("Quantity", "2");
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    fireEvent.click(screen.getByRole("button", { name: /^Drift Crew · Stone · M, / }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Style" })).toHaveTextContent("Drift Crew"));
    expect(screen.getByRole("combobox", { name: "Colour" })).toHaveTextContent("Stone");
    expect(screen.getByLabelText("Quantity")).toHaveValue(2);
    expect(totalText()).toContain(`Order total ${formatINR(2 * 3419.1)}`);
    expect(screen.queryByText(SOLD)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("the list refreshes: another in-stock size hides it, back to the sold-out SKU shows it again", async () => {
    await sellOut(EMBER_M);
    expect(await online("sku-pace-tee-ember-s")).toBeGreaterThan(0);
    renderAs(<OrderForm />);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    await pick("Size", "S");
    await waitFor(() => expect(screen.queryByText(SOLD)).not.toBeInTheDocument());
    await pick("Size", "M");
    expect(await screen.findByText(SOLD)).toBeInTheDocument();
    expect(labels()).toHaveLength(3);
  });

  it("swapping to a neighbour that leaves the original sold out offers nothing on that line", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    fireEvent.click(screen.getByRole("button", { name: /^Pace Tee · Charcoal · M, / }));
    await waitFor(() => expect(optionButtons()).toHaveLength(0));
  });

  it("each sold-out line gets its own list and the swap touches only that line", async () => {
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await line("Pace Tee", "Ember", "M");
    fireEvent.click(screen.getByRole("button", { name: "Add a line" }));
    await line("Pace Tee", "Ember", "M", 1);
    await waitFor(() => expect(screen.getAllByText(SOLD)).toHaveLength(2));
    await type("Quantity", "4", 1);
    fireEvent.click(screen.getAllByRole("button", { name: /^Pace Tee · Bone · M, / })[1]);
    await waitFor(() => expect(screen.getAllByText(SOLD)).toHaveLength(1));
    const colours = screen.getAllByRole("combobox", { name: "Colour" });
    expect(colours[0]).toHaveTextContent("Ember");
    expect(colours[1]).toHaveTextContent("Bone");
    const qtys = screen.getAllByLabelText("Quantity");
    expect(qtys[0]).toHaveValue(1);
    expect(qtys[1]).toHaveValue(4);
  });

  it("nothing shows when no neighbour has stock", async () => {
    await sellOut(EMBER_M, BONE_M, CHARCOAL_M, DRIFT_M);
    renderAs(<OrderForm />);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(/0 sellable online/);
    expect(screen.queryByText(SOLD)).not.toBeInTheDocument();
    expect(optionButtons()).toHaveLength(0);
  });

  it("nothing shows on an in-stock line", async () => {
    renderAs(<OrderForm />);
    await line("Pace Tee", "Bone", "M");
    await screen.findByText(/sellable online/);
    expect(screen.queryByText(SOLD)).not.toBeInTheDocument();
  });
});

describe("Order form - similar items and early access", () => {
  beforeEach(async () => {
    await styleRepo.update("sty-drift-crew", { launchOn: "2026-12-20" });
  });

  it("a guest before launch is not offered the not-yet-launched style", async () => {
    clock("2026-12-18T09:00:00Z");
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Customer mobile number", GUEST);
    await screen.findByText(/MRP applies/);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    expect(labels().some((l) => l!.startsWith("Drift Crew"))).toBe(false);
    expect(labels()).toHaveLength(2);
  });

  it("a member in early access is offered it; after swapping, a switch to a guest still raises the launch alert", async () => {
    clock("2026-12-18T09:00:00Z");
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Customer mobile number", MEMBER);
    await screen.findByText(/member: member prices apply/);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    fireEvent.click(screen.getByRole("button", { name: /^Drift Crew · Stone · M, / }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Style" })).toHaveTextContent("Drift Crew"));
    expect(screen.queryByText("Members only until 20 Dec 2026.")).not.toBeInTheDocument();
    await type("Customer mobile number", GUEST);
    expect(await screen.findByText("Members only until 20 Dec 2026.")).toBeInTheDocument();
  });

  it("a member three days before launch is not offered it", async () => {
    clock("2026-12-17T09:00:00Z");
    await sellOut(EMBER_M);
    renderAs(<OrderForm />);
    await type("Customer mobile number", MEMBER);
    await screen.findByText(/member: member prices apply/);
    await line("Pace Tee", "Ember", "M");
    await screen.findByText(SOLD);
    expect(labels().some((l) => l!.startsWith("Drift Crew"))).toBe(false);
  });
});

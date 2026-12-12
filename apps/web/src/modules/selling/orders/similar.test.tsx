import { balances, saleOut } from "@enzi/domain/stock/ledger";
import { fireEvent, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { OrderForm } from "./order-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => localStorage.clear());

const pick = async (label: string, option: RegExp | string) => {
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const sellOut = async (skuId: string) => {
  const m = (await ledgerRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items;
  const rows = balances(m, { skuId, locationId: "loc-bhiwandi", state: "ready" }).filter((r) => r.qty > 0);
  await ledgerRepo.append(rows.map((r) => saleOut({ skuId, locationId: "loc-bhiwandi", ...(r.binId !== undefined ? { binId: r.binId } : {}), ...(r.lotId ? { lotId: r.lotId } : {}), ownerId: r.ownerId, at: new Date().toISOString(), by: "test", refId: "t-out", qty: r.qty })));
};
const choose = async () => {
  await pick("Style", "Pace Tee");
  await pick("Colour", "Ember");
  await pick("Size", "M");
};

describe("Similar item on a sold-out line", () => {
  it("offers in-stock options and swaps the line, keeping the quantity", async () => {
    await sellOut("sku-pace-tee-ember-m");
    renderAs(<OrderForm />);
    fireEvent.change(await screen.findByLabelText("Quantity"), { target: { value: "2" } });
    await choose();
    expect(await screen.findByText("Sold out. Similar:")).toBeInTheDocument();
    const options = screen.getAllByRole("button").filter((b) => / · .* · M, /.test(b.textContent ?? ""));
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThanOrEqual(3);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
    fireEvent.click(options[0]);
    expect(screen.queryByText("Sold out. Similar:")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Quantity")).toHaveValue(2);
    const label = options[0].textContent!;
    expect(label).not.toMatch(/^Pace Tee · Ember/);
    const [style, colour] = label.split(" · ");
    expect(screen.getByRole("combobox", { name: "Style" })).toHaveTextContent(style);
    expect(screen.getByRole("combobox", { name: "Colour" })).toHaveTextContent(colour);
  });
  it("shows nothing when the item is in stock", async () => {
    renderAs(<OrderForm />);
    await choose();
    await screen.findByText(/sellable online/);
    expect(screen.queryByText("Sold out. Similar:")).not.toBeInTheDocument();
  });
});

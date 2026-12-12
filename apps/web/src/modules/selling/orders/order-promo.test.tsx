import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/src/data/seed/selling/orders.json";
import shippedSeed from "@/src/data/seed/selling/orders-shipped.json";
import styleSeed from "@/src/data/seed/stock/styles.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { orderRepo } from "./data";
import { OrderForm } from "./order-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const at = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  at("2026-12-12T09:00:00Z");
});
afterEach(() => vi.useRealTimers());

const PACE = styleSeed.find((s) => s.name === "Pace Tee")!;
const pick = async (label: string, option: RegExp | string) => {
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = async (label: string, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } });
async function fill(code: string, qty = "1", phone = "9800099999") {
  await type("Customer mobile number", phone);
  await type("Ship to: name", "Demo Buyer");
  await type("Address line", "12 Demo Road");
  await type("City", "Pune");
  await pick("State", "MH");
  await type("PIN code", "411001");
  await pick("Style", "Pace Tee");
  await pick("Colour", "Ember");
  await pick("Size", "M");
  await type("Quantity", qty);
  if (code) await type("Offer code", code);
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Payment succeeded (demo)" }));
const added = async () => (await orderRepo.list({ pageSize: 100_000 })).items.filter((o) => ![...seed, ...shippedSeed].some((s) => s.id === o.id));

describe("Member price and offers", () => {
  it("a member with no offer pays the member price and no list price is stored", async () => {
    renderAs(<OrderForm />);
    await fill("", "1", "9800010004");
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [o] = await added();
    expect(o.lines[0].unitPrice).toBe(PACE.memberPrice);
    expect(o.lines[0].listPrice).toBeUndefined();
    expect(o.lines[0].promotionId).toBeUndefined();
  });
  it("an offer works off the MRP and does not stack on the member price", async () => {
    renderAs(<OrderForm />);
    await fill("ENZI10", "1", "9800010004");
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [o] = await added();
    expect(o.lines[0]).toMatchObject({ listPrice: PACE.mrp, promotionId: "promo-enzi10", unitPrice: Math.round(PACE.mrp * 90) / 100 });
  });
});

describe("Offer code on a web order", () => {
  it("prices the line net, keeps the list price and promotion, and shows what was saved", async () => {
    renderAs(<OrderForm />);
    await fill("enzi10");
    expect(await screen.findByText(/you save/i)).toBeInTheDocument();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [o] = await added();
    expect(o.promoCode).toBe("enzi10");
    expect(o.lines[0]).toMatchObject({ promotionId: "promo-enzi10", listPrice: PACE.mrp, unitPrice: Math.round(PACE.mrp * 90) / 100 });
  });
  it("buy 2 get 1 free on tees works without a code", async () => {
    renderAs(<OrderForm />);
    await fill("", "3");
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const [o] = await added();
    expect(o.lines[0].promotionId).toBe("promo-tees-b2g1");
    expect(Math.abs(o.lines[0].unitPrice * 3 - PACE.mrp * 2)).toBeLessThan(0.05);
  });
  it("a wrong code gives a message, no discount and no order", async () => {
    renderAs(<OrderForm />);
    await fill("NOPE");
    expect(await screen.findByText(/do not know the offer code NOPE/)).toBeInTheDocument();
    submit();
    expect(await screen.findAllByText(/do not know the offer code NOPE/)).not.toHaveLength(0);
    expect(await added()).toHaveLength(0);
    expect(push).not.toHaveBeenCalled();
  });
  it("an expired code gives a message", async () => {
    vi.useRealTimers();
    at("2027-04-05T09:00:00Z");
    renderAs(<OrderForm />);
    await fill("ENZI10");
    expect(await screen.findByText(/ended on 2027-03-31/)).toBeInTheDocument();
    submit();
    await screen.findAllByText(/ended on 2027-03-31/);
    expect(await added()).toHaveLength(0);
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/src/data/seed/selling/orders.json";
import shippedSeed from "@/src/data/seed/selling/orders-shipped.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { styleRepo } from "@/src/modules/stock/styles/data";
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
beforeEach(async () => {
  localStorage.clear();
  push.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-12T09:00:00Z") });
  await styleRepo.update("sty-pace-tee", { launchOn: "2026-12-20" });
});
afterEach(() => vi.useRealTimers());

const pick = async (label: string, option: RegExp | string) => {
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = async (label: string, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } });
async function fill(phone: string) {
  await type("Customer mobile number", phone);
  await type("Ship to: name", "Demo Buyer");
  await type("Address line", "12 Demo Road");
  await type("City", "Pune");
  await pick("State", "MH");
  await type("PIN code", "411001");
  await pick("Style", "Pace Tee");
  await pick("Colour", "Ember");
  await pick("Size", "M");
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Payment succeeded (demo)" }));
const added = async () => (await orderRepo.list({ pageSize: 100_000 })).items.filter((o) => ![...seed, ...shippedSeed].some((s) => s.id === o.id));

describe("Early access on a web order", () => {
  it("a guest sees 'Members only until' the launch date and the order is refused", async () => {
    renderAs(<OrderForm />);
    await fill("9800099999");
    expect(await screen.findByText("Members only until 20 Dec 2026.")).toBeInTheDocument();
    submit();
    expect(await screen.findAllByText(/Members only until 20 Dec 2026/)).not.toHaveLength(0);
    expect(await added()).toHaveLength(0);
    expect(push).not.toHaveBeenCalled();
  });
  it("a member can order two days before launch", async () => {
    vi.setSystemTime(new Date("2026-12-18T09:00:00Z"));
    renderAs(<OrderForm />);
    await fill("9800010004");
    await screen.findByText(/member prices apply/);
    expect(screen.queryByText(/Members only until/)).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(await added()).toHaveLength(1);
  });
  it("a member three days before launch is refused too", async () => {
    vi.setSystemTime(new Date("2026-12-16T09:00:00Z"));
    renderAs(<OrderForm />);
    await fill("9800010004");
    expect(await screen.findByText("Members can order from 18 Dec 2026.")).toBeInTheDocument();
  });
});

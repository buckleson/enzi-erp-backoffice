import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import seed from "@/src/data/seed/selling/orders.json";
import shippedSeed from "@/src/data/seed/selling/orders-shipped.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { styleRepo } from "@/src/modules/stock/styles/data";
import { launchProblem, orderRepo } from "./data";
import { OrderForm } from "./order-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const LAUNCH = "2026-12-20";
const at = (iso: string) => vi.setSystemTime(new Date(iso));
beforeEach(async () => {
  localStorage.clear();
  push.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-12T09:00:00Z") });
  await styleRepo.update("sty-pace-tee", { launchOn: LAUNCH });
});
afterEach(() => vi.useRealTimers());

const GUEST = "9800099999";
const MEMBER = "9800010004";
const MSG = "Members only until 20 Dec 2026.";
const MEMBER_MSG = "Members can order from 18 Dec 2026.";

const pick = async (label: string, option: RegExp | string, index = 0) => {
  fireEvent.keyDown((await screen.findAllByRole("combobox", { name: label }))[index], { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = async (label: string, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } });
async function shipTo(phone: string) {
  await type("Customer mobile number", phone);
  await type("Ship to: name", "Demo Buyer");
  await type("Address line", "12 Demo Road");
  await type("City", "Pune");
  await pick("State", "MH");
  await type("PIN code", "411001");
}
async function line(style: string, colour: string, size: string, i = 0) {
  await pick("Style", style, i);
  await pick("Colour", colour, i);
  await pick("Size", size, i);
}
const fill = async (phone: string) => {
  await shipTo(phone);
  await line("Pace Tee", "Ember", "M");
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Payment succeeded (demo)" }));
const ids = new Set([...seed, ...shippedSeed].map((s) => s.id));
const added = async () => (await orderRepo.list({ pageSize: 100_000 })).items.filter((o) => !ids.has(o.id));
const movementCount = async () => (await ledgerRepo.list({ pageSize: 1_000_000 })).items.length;

describe("launchProblem", () => {
  it("names the launch date for a non-member before launch, nothing on launch day", () => {
    expect(launchProblem({ launchOn: LAUNCH }, false, "2026-12-19")).toBe(MSG);
    expect(launchProblem({ launchOn: LAUNCH }, false, LAUNCH)).toBeUndefined();
  });
  it("member: launch-2 is fine, launch-3 is refused", () => {
    expect(launchProblem({ launchOn: LAUNCH }, true, "2026-12-18")).toBeUndefined();
    expect(launchProblem({ launchOn: LAUNCH }, true, "2026-12-17")).toBe(MEMBER_MSG);
  });
  it("no launch date or a past one is never a problem", () => {
    expect(launchProblem({}, false, "2000-01-01")).toBeUndefined();
    expect(launchProblem({ launchOn: "2025-06-01" }, false, "2026-12-13")).toBeUndefined();
  });
  it("year-end launch names the right years and never 'undefined' or 'NaN'", () => {
    expect(launchProblem({ launchOn: "2027-01-01" }, false, "2026-12-31")).toBe("Members only until 1 Jan 2027.");
    expect(launchProblem({ launchOn: "2027-01-01" }, true, "2026-12-29")).toBe("Members can order from 30 Dec 2026.");
    expect(launchProblem({ launchOn: "2027-01-01" }, false, "2026-12-31")).not.toMatch(/undefined|NaN/);
  });
});

describe("Early access on the order form (IST clock)", () => {
  it("a member at 00:30 IST on launch-2 (still launch-3 in UTC) can order", async () => {
    at("2026-12-17T19:00:00Z");
    renderAs(<OrderForm />);
    await fill(MEMBER);
    await screen.findByText(/member prices apply/);
    expect(screen.queryByText(/Members only until/)).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(await added()).toHaveLength(1);
  });

  it("a member at 23:59 IST on launch-3 is refused and nothing is written", async () => {
    at("2026-12-17T18:29:00Z");
    const before = await movementCount();
    renderAs(<OrderForm />);
    await fill(MEMBER);
    expect(await screen.findByText(MEMBER_MSG)).toBeInTheDocument();
    expect(screen.queryByText(MSG)).not.toBeInTheDocument();
    submit();
    expect(await screen.findByText(`Pace Tee: ${MEMBER_MSG}`)).toBeInTheDocument();
    expect(await added()).toHaveLength(0);
    expect(await movementCount()).toBe(before);
    expect(push).not.toHaveBeenCalled();
  });

  it("a non-member on launch-1 is refused; the message names the date and the style", async () => {
    at("2026-12-19T06:00:00Z");
    renderAs(<OrderForm />);
    await fill(GUEST);
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    submit();
    expect(await screen.findByText(`Pace Tee: ${MSG}`)).toBeInTheDocument();
    expect(await added()).toHaveLength(0);
  });

  it("on launch day (00:30 IST) a non-member can order", async () => {
    at("2026-12-19T19:00:00Z");
    renderAs(<OrderForm />);
    await fill(GUEST);
    await screen.findByText(/Order total/);
    expect(screen.queryByText(/Members only until/)).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(await added()).toHaveLength(1);
  });

  it("a style with no launch date is always on sale", async () => {
    const s = (await styleRepo.get("sty-pace-tee"))!;
    const { launchOn: _l, ...rest } = s;
    await styleRepo.update("sty-pace-tee", { ...rest, launchOn: undefined });
    renderAs(<OrderForm />);
    await fill(GUEST);
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(await added()).toHaveLength(1);
  });

  it("a style launched in the past is on sale for a non-member", async () => {
    await styleRepo.update("sty-pace-tee", { launchOn: "2026-01-01" });
    renderAs(<OrderForm />);
    await fill(GUEST);
    expect(screen.queryByText(/Members only until/)).not.toBeInTheDocument();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("switching the phone from a guest to a member mid-form clears the line warning", async () => {
    at("2026-12-18T06:00:00Z");
    renderAs(<OrderForm />);
    await fill(GUEST);
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    await type("Customer mobile number", MEMBER);
    await screen.findByText(/member prices apply/);
    await waitFor(() => expect(screen.queryByText(MSG)).not.toBeInTheDocument());
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(await added()).toHaveLength(1);
  });

  it("switching from a member back to a guest brings the warning back and submit is refused", async () => {
    at("2026-12-18T06:00:00Z");
    renderAs(<OrderForm />);
    await fill(MEMBER);
    await screen.findByText(/member prices apply/);
    await type("Customer mobile number", GUEST);
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    submit();
    expect(await screen.findByText(`Pace Tee: ${MSG}`)).toBeInTheDocument();
    expect(await added()).toHaveLength(0);
  });
});

describe("Order submit with an early-access line in the basket", () => {
  it("one early line refuses the whole basket: no order, no stock movement", async () => {
    at("2026-12-19T06:00:00Z");
    const before = await movementCount();
    renderAs(<OrderForm />);
    await shipTo(GUEST);
    await line("Shift Hoodie", "Bone", "M", 0);
    fireEvent.click(screen.getByRole("button", { name: "Add a line" }));
    await line("Pace Tee", "Ember", "M", 1);
    expect(await screen.findAllByText(MSG)).toHaveLength(1);
    submit();
    expect(await screen.findByText(`Pace Tee: ${MSG}`)).toBeInTheDocument();
    expect(await added()).toHaveLength(0);
    expect(await movementCount()).toBe(before);
    expect(push).not.toHaveBeenCalled();
  });

  it("a double submit by a member on launch-2 records one order", async () => {
    at("2026-12-18T06:00:00Z");
    renderAs(<OrderForm />);
    await fill(MEMBER);
    await screen.findByText(/member prices apply/);
    submit();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(await added()).toHaveLength(1);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("a double submit of a refused basket writes nothing", async () => {
    at("2026-12-19T06:00:00Z");
    const before = await movementCount();
    renderAs(<OrderForm />);
    await fill(GUEST);
    submit();
    submit();
    expect(await screen.findByText(`Pace Tee: ${MSG}`)).toBeInTheDocument();
    expect(await added()).toHaveLength(0);
    expect(await movementCount()).toBe(before);
  });
});

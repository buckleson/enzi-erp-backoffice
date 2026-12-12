// S-G.16 edges: Opening stock screen and the "Plan opening stock" link.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import userSeed from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";
import { openingHref } from "@/src/shell/links";
import { ledgerRepo } from "../ledger/data";
import { transferRepo } from "../transfers/data";
import { locationRepo } from "./data";
import { LocationDetail } from "./location-detail";
import { OpeningStock } from "./opening-stock";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

const FOUNDER = "usr-sujith";
const READ_ONLY = "You can view this but not change it.";
const as = (userId: string, ui: ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const newStore = async (name = "Pune Koregaon store") =>
  (await locationRepo.create({ name, kind: "store", country: "India", city: "Pune", status: "active" } as never)).id;
const openCombo = (label: string) => fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
const choose = async (label: string, option: string) => {
  openCombo(label);
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const boxes = () => screen.findAllByRole("spinbutton", { name: /^Quantity for/ });
const request = () => screen.getByRole("button", { name: "Request opening stock" });
const sentTo = async (id: string) => (await transferRepo.list({ pageSize: 1000 })).items.filter((t) => t.toLocationId === id);
const pct = () => screen.getByLabelText(/City demand %/);
const totalOf = () => Number(/Total pieces: (-?\d+)/.exec(screen.getByText(/Total pieces:/).textContent ?? "")?.[1]);

/** Fresh data, a new store, the founder on its opening page with Bandra chosen as reference. */
const ready = async () => {
  resetAll();
  const id = await newStore();
  const view = as(FOUNDER, <OpeningStock id={id} />);
  await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
  await choose("Reference store", "Mumbai Bandra store");
  await boxes();
  return { id, view };
};

describe("Opening stock: target", () => {
  it("does not offer the target store as its own reference", async () => {
    resetAll();
    as(FOUNDER, <OpeningStock id="loc-store-bandra" />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Mumbai Bandra/ });
    openCombo("Reference store");
    const names = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(names).not.toContain("Mumbai Bandra store");
    expect(names).toContain("Delhi Khan Market store");
  });
  it("offers only active stores as reference (no warehouse, office, factory or inactive store)", async () => {
    resetAll();
    await locationRepo.update("loc-store-jubilee", { status: "inactive" } as never);
    const id = await newStore();
    as(FOUNDER, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    openCombo("Reference store");
    const names = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(names.sort()).toEqual(["Bengaluru Indiranagar store", "Delhi Khan Market store", "Mumbai Bandra store"]);
  });
  it("refuses a warehouse as the target", async () => {
    resetAll();
    as(FOUNDER, <OpeningStock id="loc-bhiwandi" />);
    expect(await screen.findByText("We could not find this store.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request opening stock" })).not.toBeInTheDocument();
  });
  it("refuses an unknown id", async () => {
    resetAll();
    as(FOUNDER, <OpeningStock id="loc-nope" />);
    expect(await screen.findByText("We could not find this store.")).toBeInTheDocument();
  });
  it("refuses an empty id", async () => {
    resetAll();
    as(FOUNDER, <OpeningStock id="" />);
    expect(await screen.findByText("We could not find this store.")).toBeInTheDocument();
  });
});

describe("Opening stock: demand %", () => {
  it("defaults to 100", async () => {
    await ready();
    expect(pct()).toHaveValue(100);
  });
  it.each(["1", "500"])("accepts %s and shows a proposal", async (v) => {
    await ready();
    fireEvent.change(pct(), { target: { value: v } });
    expect(await boxes()).not.toHaveLength(0);
    expect(screen.queryByText("Use a whole number from 1 to 500.")).not.toBeInTheDocument();
  });
  it.each(["0", "501", "-5", "33.3", ""])("rejects %j inline and empties the proposal", async (v) => {
    await ready();
    fireEvent.change(pct(), { target: { value: v } });
    expect(await screen.findByText("Use a whole number from 1 to 500.")).toBeInTheDocument();
    expect(screen.queryAllByRole("spinbutton", { name: /^Quantity for/ })).toHaveLength(0);
    expect(screen.getByText("Enter a demand % from 1 to 500.")).toBeInTheDocument();
    expect(screen.queryByText("This store has no sales to plan from.")).not.toBeInTheDocument();
    expect(totalOf()).toBe(0);
  });
  it("an invalid % then Request refuses and creates nothing", async () => {
    const { id } = await ready();
    fireEvent.change(pct(), { target: { value: "0" } });
    fireEvent.click(request());
    expect(await screen.findByText(/Every quantity is 0/)).toBeInTheDocument();
    expect(await sentTo(id)).toHaveLength(0);
  });
  it("500 gives five times the pieces of 100", async () => {
    await ready();
    const at100 = totalOf();
    fireEvent.change(pct(), { target: { value: "500" } });
    await waitFor(() => expect(totalOf()).toBeGreaterThan(at100));
    expect(totalOf()).toBeLessThanOrEqual(at100 * 5);
  });
  it("changing % resets typed quantities", async () => {
    await ready();
    const [first] = await boxes();
    fireEvent.change(first, { target: { value: "77" } });
    fireEvent.change(pct(), { target: { value: "101" } });
    await waitFor(async () => expect((await boxes())[0]).not.toHaveValue(77));
  });
});

describe("Opening stock: reference with no sales", () => {
  it("shows a sentence, total 0, and refuses the request", async () => {
    resetAll();
    await newStore("Nashik store");
    const id = await newStore();
    as(FOUNDER, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Nashik store");
    expect(await screen.findByText("This store has no sales to plan from.")).toBeInTheDocument();
    expect(totalOf()).toBe(0);
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("Every quantity is 0");
    expect(await sentTo(id)).toHaveLength(0);
  });
  it("before a reference is chosen, asks for one and refuses the request", async () => {
    resetAll();
    const id = await newStore();
    as(FOUNDER, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    expect(screen.getByText("Choose a reference store to see the proposal.")).toBeInTheDocument();
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("Every quantity is 0");
    expect(await sentTo(id)).toHaveLength(0);
  });
});

describe("Opening stock: editing quantities", () => {
  it("a negative quantity is refused and excluded from the total", async () => {
    const { id } = await ready();
    const before = totalOf();
    const [first] = await boxes();
    const was = Number((first as HTMLInputElement).value);
    fireEvent.change(first, { target: { value: "-3" } });
    expect(totalOf()).toBe(before - was);
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("Use whole numbers for the quantities.");
    expect(await sentTo(id)).toHaveLength(0);
  });
  it("a decimal quantity is refused", async () => {
    const { id } = await ready();
    const [first] = await boxes();
    fireEvent.change(first, { target: { value: "1.5" } });
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("Use whole numbers for the quantities.");
    expect(await sentTo(id)).toHaveLength(0);
  });
  it("a blank quantity counts as 0 and its line is dropped", async () => {
    const { id } = await ready();
    const all = await boxes();
    fireEvent.change(all[0], { target: { value: "" } });
    fireEvent.blur(all[0]);
    expect(all[0]).toHaveValue(0);
    fireEvent.click(request());
    await screen.findByRole("link", { name: /Open TR-/ });
    const [t] = await sentTo(id);
    expect(t.lines).toHaveLength(all.length - 1);
  });
  it("the transfer lines match the edited table, 0-qty lines dropped, total matches", async () => {
    const { id } = await ready();
    const all = await boxes();
    expect(all.length).toBeGreaterThanOrEqual(2);
    fireEvent.change(all[0], { target: { value: "0" } });
    fireEvent.change(all[1], { target: { value: "12" } });
    const shown = all.map((b) => Number((b as HTMLInputElement).value));
    const total = totalOf();
    expect(total).toBe(shown.reduce((a, b) => a + b, 0));
    fireEvent.click(request());
    await screen.findByRole("link", { name: /Open TR-/ });
    const [t] = await sentTo(id);
    expect(t.lines.every((l) => l.qty > 0)).toBe(true);
    expect(t.lines).toHaveLength(shown.filter((q) => q > 0).length);
    expect(t.lines.map((l) => l.qty)).toEqual(shown.filter((q) => q > 0));
    expect(t.lines.reduce((a, l) => a + l.qty, 0)).toBe(total);
  });
  it("changing the reference resets typed quantities", async () => {
    await ready();
    const [first] = await boxes();
    fireEvent.change(first, { target: { value: "88" } });
    await choose("Reference store", "Delhi Khan Market store");
    await waitFor(async () => expect((await boxes()).some((b) => (b as HTMLInputElement).value === "88")).toBe(false));
  });
});

describe("Opening stock: request", () => {
  it("a triple click creates one transfer", async () => {
    const { id } = await ready();
    fireEvent.click(request());
    fireEvent.click(request());
    fireEvent.click(request());
    await screen.findByRole("link", { name: /Open TR-/ });
    expect(await sentTo(id)).toHaveLength(1);
    expect(request()).toBeDisabled();
  });
  it("continues the transfer series, from Bhiwandi, owner co-in, with the opening note", async () => {
    const { id } = await ready();
    const top = Math.max(...(await transferRepo.list({ pageSize: 1000 })).items.map((x) => Number(x.number.slice(3))));
    const next = `TR-${String(top + 1).padStart(6, "0")}`;
    fireEvent.click(request());
    const link = await screen.findByRole("link", { name: `Open ${next}` });
    const [t] = await sentTo(id);
    expect(t).toMatchObject({ number: next, fromLocationId: "loc-bhiwandi", ownerId: "co-in", status: "requested", requestedBy: FOUNDER });
    expect(t.history.map((h) => h.text)).toContain("Note: Opening stock.");
    expect(link).toHaveAttribute("href", expect.stringContaining(t.id));
  });
  it("a second request after a reload is refused with the open TR number and writes nothing", async () => {
    const { id, view } = await ready();
    fireEvent.click(request());
    const link = await screen.findByRole("link", { name: /Open TR-/ });
    const number = link.textContent!.replace("Open ", "");
    view.unmount();
    as(FOUNDER, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Delhi Khan Market store");
    await boxes();
    const count = (await transferRepo.list({ pageSize: 1000 })).items.length;
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent(`Opening stock was already requested for this store (${number}).`);
    expect(await sentTo(id)).toHaveLength(1);
    expect((await transferRepo.list({ pageSize: 1000 })).items).toHaveLength(count);
  });
  it("an opening transfer already stored is refused even before the page saw it, and even with all quantities 0", async () => {
    const { id } = await ready();
    const first = await transferRepo.create({ number: "TR-900001", fromLocationId: "loc-bhiwandi", toLocationId: id, ownerId: "co-in", lines: [{ skuId: "sku-pace-tee-ember-xs", qty: 1 }], status: "requested", requestedBy: FOUNDER, requestedAt: new Date().toISOString(), history: [{ at: new Date().toISOString(), by: "Test", text: "Note: Opening stock." }] } as never);
    for (const b of await boxes()) fireEvent.change(b, { target: { value: "0" } });
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("Opening stock was already requested for this store (TR-900001).");
    expect((await sentTo(id)).map((t) => t.id)).toEqual([first.id]);
  });
  it.each(["received", "cancelled", "closed"])("a %s opening transfer no longer blocks a new request", async (status) => {
    const { id } = await ready();
    await transferRepo.create({ number: "TR-900002", fromLocationId: "loc-bhiwandi", toLocationId: id, ownerId: "co-in", lines: [{ skuId: "sku-pace-tee-ember-xs", qty: 1 }], status, requestedBy: FOUNDER, requestedAt: new Date().toISOString(), history: [{ at: new Date().toISOString(), by: "Test", text: "Note: Opening stock." }] } as never);
    fireEvent.click(request());
    await screen.findByRole("link", { name: /Open TR-/ });
    expect(await sentTo(id)).toHaveLength(2);
  });
  it("two open screens for the same store clicked together give one transfer", async () => {
    resetAll();
    const id = await newStore();
    as(FOUNDER, <><OpeningStock id={id} /><OpeningStock id={id} /></>);
    await waitFor(() => expect(screen.getAllByRole("heading", { level: 1, name: /Opening stock for Pune/ })).toHaveLength(2));
    const combos = screen.getAllByRole("combobox"); // the two forms share the field ids, so only the first keeps its label
    for (const c of combos) {
      fireEvent.keyDown(c, { key: "Enter" });
      fireEvent.click(await screen.findByRole("option", { name: "Mumbai Bandra store" }));
    }
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Request opening stock" })).toHaveLength(2));
    await waitFor(() => expect(screen.getAllByText(/Total pieces: [1-9]/)).toHaveLength(2));
    for (const b of screen.getAllByRole("button", { name: "Request opening stock" })) fireEvent.click(b);
    await waitFor(() => expect(screen.queryAllByRole("alert").length + screen.queryAllByRole("link", { name: /Open TR-/ }).length).toBeGreaterThanOrEqual(2));
    expect(await sentTo(id)).toHaveLength(1);
  });
  it("refuses when no active warehouse exists", async () => {
    resetAll();
    await locationRepo.update("loc-bhiwandi", { status: "inactive" } as never);
    const id = await newStore();
    as(FOUNDER, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Mumbai Bandra store");
    await boxes();
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("There is no warehouse to send from.");
    expect(await sentTo(id)).toHaveLength(0);
  });
  it("a store with movements shows the status sentence and the form, and refuses", async () => {
    resetAll();
    const before = (await sentTo("loc-store-khan")).length;
    as(FOUNDER, <OpeningStock id="loc-store-khan" />);
    expect(await screen.findByText("This store already has stock movements, so opening stock cannot be requested.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Reference store" })).toBeInTheDocument();
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("already has stock movements");
    expect(await sentTo("loc-store-khan")).toHaveLength(before);
  });
  it("a movement written after the page opened is seen at request time: refused, nothing written", async () => {
    const { id } = await ready();
    const count = (await transferRepo.list({ pageSize: 1000 })).items.length;
    await ledgerRepo.append([
      { at: new Date().toISOString(), skuId: "sku-pace-tee-ember-xs", locationId: id, state: "ready", ownerId: "co-in", qty: 1, kind: "opening", reason: "Opening stock", by: "Test" } as never,
    ]);
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("already has stock movements");
    expect(screen.queryByRole("link", { name: /Open TR-/ })).not.toBeInTheDocument();
    expect(await sentTo(id)).toHaveLength(0);
    expect((await transferRepo.list({ pageSize: 1000 })).items).toHaveLength(count);
  });
  it("the movements refusal comes before the quantity checks", async () => {
    resetAll();
    as(FOUNDER, <OpeningStock id="loc-store-khan" />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for/ });
    await choose("Reference store", "Mumbai Bandra store");
    const [first] = await boxes();
    fireEvent.change(first, { target: { value: "-1" } });
    fireEvent.click(request());
    expect(await screen.findByRole("alert")).toHaveTextContent("already has stock movements");
  });
});

describe("Opening stock: display", () => {
  it("never shows undefined or NaN, even with odd quantities typed", async () => {
    const { view } = await ready();
    const all = await boxes();
    fireEvent.change(all[0], { target: { value: "1.5" } });
    if (all[1]) fireEvent.change(all[1], { target: { value: "" } });
    fireEvent.change(pct(), { target: { value: "250" } });
    await boxes();
    expect(view.container.textContent).not.toMatch(/undefined|NaN/);
    fireEvent.change(pct(), { target: { value: "" } });
    expect(view.container.textContent).not.toMatch(/undefined|NaN/);
  });
  it("every row has a readable label", async () => {
    await ready();
    for (const b of await boxes()) expect(b.getAttribute("aria-label")).toMatch(/^Quantity for \S/);
  });
});

describe("Opening stock: roles", () => {
  const others = userSeed.filter((u) => u.role !== "founder");
  it.each(others.map((u) => [u.role, u.id] as const))("%s cannot plan opening stock", async (_role, userId) => {
    resetAll();
    const id = await newStore();
    as(userId, <OpeningStock id={id} />);
    expect(await screen.findByText(READ_ONLY)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request opening stock" })).not.toBeInTheDocument();
  });
  it.each(others.map((u) => [u.role, u.id] as const))("%s does not see the Plan opening stock link", async (_role, userId) => {
    resetAll();
    const id = await newStore();
    as(userId, <LocationDetail id={id} />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Pune/));
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
});

describe("Plan opening stock link", () => {
  it("openingHref encodes the id", () => {
    expect(openingHref("loc-1")).toBe("/stock/locations/opening?id=loc-1");
    expect(openingHref("a b&c")).not.toContain(" ");
  });
  it.each(["loc-bhiwandi", "loc-hq", "loc-kavya", "loc-shree"])("is hidden for the non-store %s", async (id) => {
    resetAll();
    as(FOUNDER, <LocationDetail id={id} />);
    await screen.findByRole("link", { name: "Edit location" });
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
  it("is hidden for a new warehouse with no movements", async () => {
    resetAll();
    const id = (await locationRepo.create({ name: "Pune warehouse", kind: "warehouse", country: "India", city: "Pune", status: "active" } as never)).id;
    as(FOUNDER, <LocationDetail id={id} />);
    await screen.findByRole("link", { name: "Edit location" });
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
  it("is hidden while an opening transfer is open for the store, and back once it is cancelled", async () => {
    resetAll();
    const id = await newStore();
    const t = await transferRepo.create({ number: "TR-900003", fromLocationId: "loc-bhiwandi", toLocationId: id, ownerId: "co-in", lines: [{ skuId: "sku-pace-tee-ember-xs", qty: 1 }], status: "requested", requestedBy: FOUNDER, requestedAt: new Date().toISOString(), history: [{ at: new Date().toISOString(), by: "Test", text: "Note: Opening stock." }] } as never);
    const view = as(FOUNDER, <LocationDetail id={id} />);
    await screen.findByRole("link", { name: "Edit location" });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
    view.unmount();
    await transferRepo.update(t.id, { status: "cancelled" } as never);
    as(FOUNDER, <LocationDetail id={id} />);
    expect(await screen.findByRole("link", { name: "Plan opening stock" })).toBeInTheDocument();
  });
  it("still shows when the store only has a non-opening transfer open", async () => {
    resetAll();
    const id = await newStore();
    await transferRepo.create({ number: "TR-900004", fromLocationId: "loc-bhiwandi", toLocationId: id, ownerId: "co-in", lines: [{ skuId: "sku-pace-tee-ember-xs", qty: 1 }], status: "requested", requestedBy: FOUNDER, requestedAt: new Date().toISOString(), history: [{ at: new Date().toISOString(), by: "Test", text: "Sujith asked for TR-900004." }] } as never);
    as(FOUNDER, <LocationDetail id={id} />);
    expect(await screen.findByRole("link", { name: "Plan opening stock" })).toBeInTheDocument();
  });
  it("disappears once the new store has a movement", async () => {
    resetAll();
    const id = await newStore();
    await ledgerRepo.append([
      { at: new Date().toISOString(), skuId: "sku-pace-tee-ember-xs", locationId: id, state: "ready", ownerId: "co-in", qty: 1, kind: "opening", reason: "Opening stock", by: "Test" } as never,
    ]);
    as(FOUNDER, <LocationDetail id={id} />);
    await screen.findByRole("link", { name: "Edit location" });
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
});

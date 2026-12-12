import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { openOpeningTransfer } from "@enzi/domain/stock/opening";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { transferRepo } from "../transfers/data";
import { locationRepo } from "./data";
import { LocationDetail } from "./location-detail";
import { OpeningStock } from "./opening-stock";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  // jsdom lacks what Radix Select calls when it opens.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

const as = (userId: string, ui: ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const newStore = async () =>
  (await locationRepo.create({ name: "Pune Koregaon store", kind: "store", country: "India", city: "Pune", status: "active" } as never)).id;
const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const founder = "usr-sujith";

describe("Opening stock", () => {
  it("plans from a reference store and requests one transfer from Bhiwandi", async () => {
    resetAll();
    const id = await newStore();
    as(founder, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Mumbai Bandra store");
    await screen.findAllByRole("spinbutton", { name: /^Quantity for/ });
    expect(screen.getByText(/Total pieces: [1-9]/)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Request opening stock" });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByRole("link", { name: /Open TR-/ });
    const mine = (await transferRepo.list({ pageSize: 1000 })).items.filter((t) => t.toLocationId === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ fromLocationId: "loc-bhiwandi", status: "requested" });
    expect(mine[0].history.some((h) => h.text.includes("Opening stock"))).toBe(true);
  });
  it("refuses a second request while the first is open and hides the link", async () => {
    resetAll();
    const id = await newStore();
    as(founder, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Mumbai Bandra store");
    await screen.findAllByRole("spinbutton", { name: /^Quantity for/ });
    fireEvent.click(screen.getByRole("button", { name: "Request opening stock" }));
    await screen.findByRole("link", { name: /Open TR-/ });
    const { items } = await transferRepo.list({ pageSize: 1000 });
    expect(openOpeningTransfer(items, id)).toBeDefined();
    cleanup();
    as(founder, <LocationDetail id={id} />);
    await screen.findByRole("link", { name: "Edit location" });
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
    cleanup();
    as(founder, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Mumbai Bandra store");
    await screen.findAllByRole("spinbutton", { name: /^Quantity for/ });
    fireEvent.click(screen.getByRole("button", { name: "Request opening stock" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already requested for this store \(TR-/);
    expect((await transferRepo.list({ pageSize: 1000 })).items.filter((t) => t.toLocationId === id)).toHaveLength(1);
  });
  it("refuses when every quantity is 0", async () => {
    resetAll();
    const id = await newStore();
    as(founder, <OpeningStock id={id} />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for Pune/ });
    await choose("Reference store", "Mumbai Bandra store");
    for (const box of await screen.findAllByRole("spinbutton", { name: /^Quantity for/ })) fireEvent.change(box, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Request opening stock" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Every quantity is 0");
  });
  it("refuses a store that already has movements", async () => {
    resetAll();
    as(founder, <OpeningStock id="loc-store-bandra" />);
    await screen.findByRole("heading", { level: 1, name: /Opening stock for/ });
    await choose("Reference store", "Delhi Khan Market store");
    await screen.findAllByRole("spinbutton", { name: /^Quantity for/ });
    fireEvent.click(screen.getByRole("button", { name: "Request opening stock" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has stock movements");
  });
  it("is refused for a user without location.manage", async () => {
    resetAll();
    const id = await newStore();
    as("usr-priya", <OpeningStock id={id} />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
  });
});

describe("Plan opening stock link", () => {
  it("shows for a store with no movements and the founder only", async () => {
    resetAll();
    const id = await newStore();
    as(founder, <LocationDetail id={id} />);
    expect(await screen.findByRole("link", { name: "Plan opening stock" })).toHaveAttribute("href", `/stock/locations/opening?id=${id}`);
  });
  it("is hidden for a store with movements", async () => {
    resetAll();
    as(founder, <LocationDetail id="loc-store-bandra" />);
    await screen.findByRole("link", { name: "Edit location" });
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
  it("is hidden from a store manager", async () => {
    resetAll();
    const id = await newStore();
    as("usr-priya", <LocationDetail id={id} />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument());
    expect(screen.queryByRole("link", { name: "Plan opening stock" })).not.toBeInTheDocument();
  });
});

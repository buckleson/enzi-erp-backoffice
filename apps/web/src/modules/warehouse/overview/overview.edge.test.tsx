// S4.4.2 edges: the warehouse overview screen on the seed data — roles, links, next dispatch at the IST day boundary, display.
import { screen, within } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { WarehouseOverview } from "./overview";

const TZ = process.env.TZ;
beforeEach(() => {
  resetAll();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  if (TZ === undefined) delete process.env.TZ;
  else process.env.TZ = TZ;
});

const tile = async (label: string) => (await screen.findByText(label)).closest("a")!;
const TILES: [string, string][] = [
  ["To put away", "/warehouse/putaway"],
  ["Transfers to pick", "/warehouse/transfer-batches"],
  ["Online orders to pick", "/warehouse/order-picks"],
  ["Packed, not on a manifest", "/warehouse/manifests"],
  ["Bins breaking their rules", "/stock/locations/view?id=loc-bhiwandi"],
  ["Arrivals waiting", "/warehouse/arrivals"],
];

describe("roles", () => {
  it.each([
    ["auditor", "usr-anil"],
    ["qc", "usr-meera"],
    ["sourcing", "usr-aditi"],
    ["warehouse", "usr-rajesh"],
    ["founder", "usr-sujith"],
  ])("%s sees all six tiles", async (_role, user) => {
    renderAs(<WarehouseOverview />, user);
    for (const [label] of TILES) expect(await tile(label)).toBeInTheDocument();
    expect(screen.queryByText(/You don't have access/)).not.toBeInTheDocument();
  });

  it.each([
    ["store", "usr-priya"],
    ["designer", "usr-kabir"],
    ["finance", "usr-farah"],
    ["support", "usr-neha"],
  ])("%s is refused and sees no tile or number", async (_role, user) => {
    renderAs(<WarehouseOverview />, user);
    expect(await screen.findByText("You don't have access to Warehouse.")).toBeInTheDocument();
    for (const [label] of TILES) expect(screen.queryByText(label)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /putaway|To put away/ })).not.toBeInTheDocument();
  });
});

describe("links", () => {
  it.each(TILES)("%s links to %s", async (label, href) => {
    renderAs(<WarehouseOverview />, "usr-anil");
    expect(await tile(label)).toHaveAttribute("href", href);
  });
});

describe("display", () => {
  it("never prints undefined or NaN, and every tile value is a whole number", async () => {
    const { container } = renderAs(<WarehouseOverview />, "usr-rajesh");
    await tile("Arrivals waiting");
    expect(container.textContent).not.toMatch(/undefined|NaN|null/);
    for (const [label] of TILES) {
      const value = (await tile(label)).querySelector("[data-numeric]")!.textContent!;
      expect(value, label).toMatch(/^\d+$/);
    }
  });

  it("shows the open batches, next dispatch and documents missing meta lines in their exact form", async () => {
    renderAs(<WarehouseOverview />, "usr-rajesh");
    expect(within(await tile("Transfers to pick")).getByText(/^\d+ open batches · Next dispatch: (Tue|Fri) \d{4}-\d{2}-\d{2} \(demo\)$/)).toBeInTheDocument();
    expect(within(await tile("Arrivals waiting")).getByText(/^\d+ documents missing$/)).toBeInTheDocument();
    expect(within(await tile("Packed, not on a manifest")).getByText(/^(No open manifests|Open manifests: .+ \d+(, .+ \d+)*)$/)).toBeInTheDocument();
  });
});

describe("next dispatch from the local (IST) date", () => {
  const at = async (iso: string) => {
    process.env.TZ = "Asia/Kolkata";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
    renderAs(<WarehouseOverview />, "usr-rajesh");
    return within(await tile("Transfers to pick"));
  };

  it("on a Tuesday the next dispatch is that Tuesday", async () => {
    expect((await at("2026-12-15T06:00:00.000Z")).getByText(/Next dispatch: Tue 2026-12-15 \(demo\)/)).toBeInTheDocument();
  });

  it("on a Friday the next dispatch is that Friday", async () => {
    expect((await at("2026-12-18T06:00:00.000Z")).getByText(/Next dispatch: Fri 2026-12-18 \(demo\)/)).toBeInTheDocument();
  });

  it("on a Saturday the next dispatch is the coming Tuesday", async () => {
    expect((await at("2026-12-19T06:00:00.000Z")).getByText(/Next dispatch: Tue 2026-12-22 \(demo\)/)).toBeInTheDocument();
  });

  it("at 23:59 IST on Tuesday it is still that Tuesday", async () => {
    expect((await at("2026-12-15T18:29:00.000Z")).getByText(/Next dispatch: Tue 2026-12-15 \(demo\)/)).toBeInTheDocument();
  });

  it("at 00:30 IST on Wednesday (still Tuesday in UTC) it moves on to Friday", async () => {
    expect((await at("2026-12-15T19:00:00.000Z")).getByText(/Next dispatch: Fri 2026-12-18 \(demo\)/)).toBeInTheDocument();
  });

  it("at 00:30 IST on Saturday (still Friday in UTC) it moves on to Tuesday", async () => {
    expect((await at("2026-12-18T19:00:00.000Z")).getByText(/Next dispatch: Tue 2026-12-22 \(demo\)/)).toBeInTheDocument();
  });
});

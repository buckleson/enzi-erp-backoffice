// S4.4.2 edges: how the overview prints 0 / 1 / many for each tile, with the numbers faked (the counting is covered in data.edge.test.ts).
import { screen, within } from "@testing-library/react";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import type { useWarehouseOverview } from "./data";
import { WarehouseOverview } from "./overview";

type Result = ReturnType<typeof useWarehouseOverview>;
type Numbers = Extract<Result, { loading: false }>["numbers"];
const fake = vi.hoisted(() => ({ value: { loading: true } as unknown }));
vi.mock("./data", async (orig) => ({ ...(await orig<typeof import("./data")>()), useWarehouseOverview: () => fake.value }));

const zero: Numbers = {
  toPutAway: 0,
  transfersToPick: 0,
  openBatches: 0,
  nextDispatch: { day: "Tue", date: "2026-12-15" },
  onlineToPick: 0,
  packedNotManifested: 0,
  openManifestsByCourier: [],
  binBreaches: 0,
  arrivalsWaiting: 0,
  documentsMissing: 0,
};
const show = (numbers: Partial<Numbers>, warehouseId: string | null = "loc-bhiwandi", user = "usr-rajesh") => {
  fake.value = { loading: false, warehouseId: warehouseId ?? undefined, numbers: { ...zero, ...numbers } };
  return renderAs(<WarehouseOverview />, user);
};
const tile = (label: string) => within(screen.getByText(label).closest("a")!);
const value = (label: string) => screen.getByText(label).closest("a")!.querySelector("[data-numeric]")!.textContent;

beforeEach(() => localStorage.clear());

describe("0 / 1 / many on each tile", () => {
  it("all zero: every tile shows 0, no open manifests, 0 documents missing", () => {
    const { container } = show({});
    for (const l of ["To put away", "Transfers to pick", "Online orders to pick", "Packed, not on a manifest", "Bins breaking their rules", "Arrivals waiting"]) expect(value(l), l).toBe("0");
    expect(tile("Transfers to pick").getByText("0 open batches · Next dispatch: Tue 2026-12-15 (demo)")).toBeInTheDocument();
    expect(tile("Packed, not on a manifest").getByText("No open manifests")).toBeInTheDocument();
    expect(tile("Arrivals waiting").getByText("0 documents missing")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/undefined|NaN/);
  });

  it("one of each", () => {
    show({ toPutAway: 1, transfersToPick: 1, openBatches: 1, onlineToPick: 1, packedNotManifested: 1, openManifestsByCourier: [{ courier: "DTDC", count: 1 }], binBreaches: 1, arrivalsWaiting: 1, documentsMissing: 1 });
    for (const l of ["To put away", "Transfers to pick", "Online orders to pick", "Packed, not on a manifest", "Bins breaking their rules", "Arrivals waiting"]) expect(value(l), l).toBe("1");
    expect(tile("Transfers to pick").getByText("1 open batches · Next dispatch: Tue 2026-12-15 (demo)")).toBeInTheDocument();
    expect(tile("Packed, not on a manifest").getByText("Open manifests: DTDC 1")).toBeInTheDocument();
    expect(tile("Arrivals waiting").getByText("1 documents missing")).toBeInTheDocument();
  });

  it("many, with several couriers listed in order", () => {
    show({ toPutAway: 134, transfersToPick: 12, openBatches: 3, nextDispatch: { day: "Fri", date: "2027-01-01" }, packedNotManifested: 7, openManifestsByCourier: [{ courier: "DTDC", count: 2 }, { courier: "Delhivery", count: 1 }], arrivalsWaiting: 4, documentsMissing: 9 });
    expect(value("To put away")).toBe("134");
    expect(tile("Transfers to pick").getByText("3 open batches · Next dispatch: Fri 2027-01-01 (demo)")).toBeInTheDocument();
    expect(tile("Packed, not on a manifest").getByText("Open manifests: DTDC 2, Delhivery 1")).toBeInTheDocument();
    expect(tile("Arrivals waiting").getByText("9 documents missing")).toBeInTheDocument();
  });
});

describe("links", () => {
  it("bins tile links to the warehouse location", () => {
    show({}, "loc-xyz");
    expect(screen.getByText("Bins breaking their rules").closest("a")).toHaveAttribute("href", "/stock/locations/view?id=loc-xyz");
  });
  it("with no warehouse the bins tile falls back to the locations list, never an id of undefined", () => {
    show({}, null);
    expect(screen.getByText("Bins breaking their rules").closest("a")).toHaveAttribute("href", "/stock/locations");
  });
});

describe("loading and access", () => {
  it("while loading shows no tile and no number", () => {
    fake.value = { loading: true };
    renderAs(<WarehouseOverview />, "usr-rajesh");
    expect(screen.queryByText("To put away")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });
  it("a refused role is refused even while the data loads", () => {
    fake.value = { loading: true };
    renderAs(<WarehouseOverview />, "usr-priya");
    expect(screen.getByText("You don't have access to Warehouse.")).toBeInTheDocument();
  });
  it("a refused role never sees the numbers once loaded", () => {
    show({ toPutAway: 5 }, "loc-bhiwandi", "usr-kabir");
    expect(screen.getByText("You don't have access to Warehouse.")).toBeInTheDocument();
    expect(screen.queryByText("5")).not.toBeInTheDocument();
  });
});

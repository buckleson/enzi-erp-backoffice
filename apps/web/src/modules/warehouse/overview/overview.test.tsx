import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { overviewNumbers, type OverviewData } from "./data";
import { WarehouseOverview } from "./overview";

beforeEach(() => localStorage.clear());

const empty: OverviewData = { warehouseId: "loc-w", bins: [], ledger: [], arrivals: [], receipts: [], transfers: [], batches: [], shipments: [], manifests: [], today: "2026-12-14" };
const tile = async (label: string) => (await screen.findByText(label)).closest("a")!;

describe("Warehouse overview tiles (seed)", () => {
  it("shows every tile linking to its list", async () => {
    renderAs(<WarehouseOverview />, "usr-rajesh");
    expect(await tile("To put away")).toHaveAttribute("href", "/warehouse/putaway");
    expect(await tile("Transfers to pick")).toHaveAttribute("href", "/warehouse/transfer-batches");
    expect(await tile("Online orders to pick")).toHaveAttribute("href", "/warehouse/order-picks");
    expect(await tile("Packed, not on a manifest")).toHaveAttribute("href", "/warehouse/manifests");
    expect(await tile("Bins breaking their rules")).toHaveAttribute("href", "/stock/locations/view?id=loc-bhiwandi");
    expect(await tile("Arrivals waiting")).toHaveAttribute("href", "/warehouse/arrivals");
  });
  it("counts the seeded put-away backlog and shows the next dispatch day as a demo", async () => {
    renderAs(<WarehouseOverview />, "usr-rajesh");
    expect(within(await tile("To put away")).getByText("134")).toBeInTheDocument();
    expect(within(await tile("Transfers to pick")).getByText(/Next dispatch: (Tue|Fri) \d{4}-\d{2}-\d{2} \(demo\)/)).toBeInTheDocument();
    expect(within(await tile("Packed, not on a manifest")).getByText("No open manifests")).toBeInTheDocument();
  });
  it("is visible read-only to the auditor", async () => {
    renderAs(<WarehouseOverview />, "usr-anil");
    expect(await tile("To put away")).toBeInTheDocument();
  });
  it("refuses a user outside the warehouse area", async () => {
    renderAs(<WarehouseOverview />, "usr-priya");
    expect(await screen.findByText(/Warehouse/)).toBeInTheDocument();
    expect(screen.queryByText("To put away")).not.toBeInTheDocument();
  });
});

describe("overviewNumbers", () => {
  it("counts bins over their limit or mixing style-colours where only one is allowed", () => {
    const mv = (skuId: string, binId: string, qty: number) => ({ skuId, binId, locationId: "loc-w", state: "ready", ownerId: "co-in", qty, kind: "receipt" }) as never;
    const n = overviewNumbers({
      ...empty,
      bins: [{ code: "A-01-01", maxPieces: 5 }, { code: "A-01-02", oneStyleColour: true }, { code: "A-01-03", maxPieces: 50 }],
      ledger: [mv("sku-a-red-m", "A-01-01", 6), mv("sku-a-red-m", "A-01-02", 1), mv("sku-a-blue-m", "A-01-02", 1), mv("sku-a-red-m", "A-01-03", 4)],
    });
    expect(n.binBreaches).toBe(2);
  });
  it("is all zero for no documents", () => {
    expect(overviewNumbers(empty)).toMatchObject({ toPutAway: 0, transfersToPick: 0, openBatches: 0, onlineToPick: 0, packedNotManifested: 0, openManifestsByCourier: [], binBreaches: 0, arrivalsWaiting: 0, documentsMissing: 0 });
  });
  it("counts each source and groups open manifests by courier", () => {
    const n = overviewNumbers({
      ...empty,
      transfers: [{ status: "requested" }, { status: "requested" }, { status: "closed" }],
      batches: [{ status: "open" }, { status: "picked" }],
      shipments: [{ id: "a", status: "pick" }, { id: "b", status: "packed" }, { id: "c", status: "packed" }],
      manifests: [{ status: "open", courier: "DTDC", shipmentIds: ["b"] }, { status: "open", courier: "DTDC", shipmentIds: [] }, { status: "closed", courier: "Delhivery", shipmentIds: ["c"] }],
    });
    expect(n).toMatchObject({ transfersToPick: 2, openBatches: 1, onlineToPick: 1, packedNotManifested: 1, openManifestsByCourier: [{ courier: "DTDC", count: 2 }] });
    expect(n.nextDispatch).toEqual({ day: "Tue", date: "2026-12-15" });
  });
});

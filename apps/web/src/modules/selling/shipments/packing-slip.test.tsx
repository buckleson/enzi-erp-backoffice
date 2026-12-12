import { fireEvent, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { PackingSlip } from "./packing-slip";
import { ShipmentDetail } from "./shipment-detail";
import { shipmentRepo } from "./data";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

beforeAll(() => {
  window.print = vi.fn();
});
beforeEach(() => localStorage.clear());

describe("packing slip", () => {
  it("shows number, order, ship-to, lines and total pieces, with no prices", async () => {
    const { container } = renderAs(<PackingSlip id="shp-seed-15" />);
    expect(await screen.findByText("SHP-000015")).toBeInTheDocument();
    expect(screen.getByText(/Base Layer · Navy · XS/)).toBeInTheDocument();
    expect(screen.getByText("Total pieces").parentElement).toHaveTextContent("2");
    expect(screen.getByText(/^Packed /)).toBeInTheDocument();
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/₹|undefined|NaN|Rate|Amount|Price/);
    fireEvent.click(screen.getByRole("button", { name: "Print or save as PDF" }));
    expect(window.print).toHaveBeenCalled();
  });

  it("shows a plain message for an unknown id", async () => {
    renderAs(<PackingSlip id="nope" />);
    expect(await screen.findByText("We can't find that shipment.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to shipments" })).toBeInTheDocument();
  });

  it("shows a plain message for a shipment not yet packed", async () => {
    await shipmentRepo.update("shp-seed-15", { status: "picked" } as never);
    renderAs(<PackingSlip id="shp-seed-15" />);
    expect(await screen.findByText("This shipment is not packed yet.")).toBeInTheDocument();
  });
});

describe("packing slip link on shipment detail", () => {
  it("appears for a packed-or-later shipment", async () => {
    renderAs(<ShipmentDetail id="shp-seed-15" />);
    const link = await screen.findByRole("link", { name: "Print packing slip" });
    expect(link).toHaveAttribute("href", expect.stringContaining("/selling/shipments/packing-slip?id=shp-seed-15"));
  });
});

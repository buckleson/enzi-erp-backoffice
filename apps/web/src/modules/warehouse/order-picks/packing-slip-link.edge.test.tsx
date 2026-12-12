// S4.6.3 edges: the "Packed. Print packing slip" row in Online picks → To pack (session-local, once per shipment).
import { fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { shipmentRepo, useShipmentAction } from "@/src/modules/selling/shipments/data";
import { packingSlipHref } from "@/src/shell/links";
import { useStartPicking } from "./data";
import { OrderPicks } from "./order-picks";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/warehouse/order-picks"), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeEach(() => localStorage.clear());

const WAREHOUSE = "usr-rajesh";
const ALL = { pageSize: 100_000 };
const ORD_02 = "ord-seed-02"; // ENZ-100231
const ORD_03 = "ord-seed-03"; // ENZ-100232
const SLIP = "Print packing slip";

const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
const hook = <T,>(use: () => T) => {
  localStorage.setItem(SESSION_KEY, WAREHOUSE);
  return renderHook(use, { wrapper }).result.current;
};
const status = async (id: string) => (await shipmentRepo.list(ALL)).items.find((s) => s.id === id)!.status;

/** Starts and confirms picking for each order through the hooks; hands back the picked shipments. */
async function picked(...orderIds: string[]) {
  const before = new Set((await shipmentRepo.list(ALL)).items.map((s) => s.id));
  const r = await hook(useStartPicking)(orderIds);
  if (!r.ok) throw new Error(r.error);
  const made = (await shipmentRepo.list(ALL)).items.filter((s) => !before.has(s.id));
  const out = orderIds.map((o) => made.find((s) => s.orderId === o)!);
  for (const s of out) expect(await hook(useShipmentAction)({ kind: "pick", id: s.id })).toMatchObject({ ok: true });
  return out;
}

describe("To pack: the packing slip link after Pack", () => {
  it("no link before Pack", async () => {
    const [s] = await picked(ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    await screen.findByRole("button", { name: `Pack ${s.number}` });
    expect(screen.queryByRole("link", { name: SLIP })).toBeNull();
  });

  it("right after Pack the row stays as '<number> Packed. Print packing slip' with the slip href", async () => {
    const [s] = await picked(ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    fireEvent.click(await screen.findByRole("button", { name: `Pack ${s.number}` }));
    const link = await screen.findByRole("link", { name: SLIP });
    expect(link).toHaveAttribute("href", packingSlipHref(s.id));
    const row = link.parentElement!;
    expect(row).toHaveTextContent(new RegExp(`^${s.number}\\s*Packed\\.\\s*${SLIP}$`));
    expect(await status(s.id)).toBe("packed");
    await waitFor(() => expect(screen.queryByRole("button", { name: `Pack ${s.number}` })).toBeNull());
  });

  it("a double click on Pack gives exactly one link", async () => {
    const [s] = await picked(ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    const pack = await screen.findByRole("button", { name: `Pack ${s.number}` });
    fireEvent.click(pack);
    fireEvent.click(pack);
    await screen.findByRole("link", { name: SLIP });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getAllByRole("link", { name: SLIP })).toHaveLength(1);
    expect(screen.getAllByText(s.number)).toHaveLength(1);
  });

  it("two shipments packed one after the other: one link each, in number order", async () => {
    const [a, b] = await picked(ORD_02, ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    const [first, second] = [a, b].sort((x, y) => y.number.localeCompare(x.number)); // pack the higher number first
    fireEvent.click(await screen.findByRole("button", { name: `Pack ${first.number}` }));
    await screen.findByRole("link", { name: SLIP });
    fireEvent.click(await screen.findByRole("button", { name: `Pack ${second.number}` }));
    await waitFor(() => expect(screen.getAllByRole("link", { name: SLIP })).toHaveLength(2));
    const hrefs = screen.getAllByRole("link", { name: SLIP }).map((l) => l.getAttribute("href"));
    const sorted = [a, b].sort((x, y) => x.number.localeCompare(y.number));
    expect(hrefs).toEqual(sorted.map((s) => packingSlipHref(s.id)));
  });

  it("a refused Pack (the shipment went back to pick elsewhere) gives no link", async () => {
    const [s] = await picked(ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    const pack = await screen.findByRole("button", { name: `Pack ${s.number}` });
    await shipmentRepo.update(s.id, { status: "pick" } as never);
    fireEvent.click(pack);
    await new Promise((r) => setTimeout(r, 100));
    expect(await status(s.id)).toBe("pick");
    expect(screen.queryByRole("link", { name: SLIP })).toBeNull();
  });

  it("session-local: a fresh screen does not show the link for an earlier pack", async () => {
    const [s] = await picked(ORD_03);
    const first = renderAs(<OrderPicks />, WAREHOUSE);
    fireEvent.click(await screen.findByRole("button", { name: `Pack ${s.number}` }));
    await screen.findByRole("link", { name: SLIP });
    first.unmount();
    renderAs(<OrderPicks />, WAREHOUSE);
    expect(await screen.findByText("Nothing is waiting to be packed.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: SLIP })).toBeNull();
  });

  it("a shipment packed somewhere else (not on this screen) gets no link here", async () => {
    const [s] = await picked(ORD_03);
    renderAs(<OrderPicks />, WAREHOUSE);
    await screen.findByRole("button", { name: `Pack ${s.number}` });
    expect(await hook(useShipmentAction)({ kind: "pack", id: s.id })).toMatchObject({ ok: true });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("link", { name: SLIP })).toBeNull();
  });

  it("packing the last one: 'Nothing is waiting' and the packed row both show, no 'undefined'", async () => {
    const [s] = await picked(ORD_03);
    const { container } = renderAs(<OrderPicks />, WAREHOUSE);
    fireEvent.click(await screen.findByRole("button", { name: `Pack ${s.number}` }));
    const link = await screen.findByRole("link", { name: SLIP });
    const card = link.closest("div.flex.flex-col") as HTMLElement;
    await waitFor(() => expect(within(card).getByText("Nothing is waiting to be packed.")).toBeInTheDocument());
    expect(container.textContent).not.toMatch(/undefined|NaN/);
  });
});

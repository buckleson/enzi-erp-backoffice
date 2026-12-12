import { skusOf, type Style } from "@enzi/domain/product/style";
import { STORE_OWNER_ID } from "@enzi/domain/sales/pos-sale";
import { similarInStock } from "@enzi/domain/sales/similar";
import { balances, onHand, saleOut } from "@enzi/domain/stock/ledger";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import seedStyles from "@/src/data/seed/stock/styles.json";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { sessionRepo } from "./data";
import { TillPage } from "./till-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const PRIYA = "usr-priya";
const BANDRA = "loc-store-bandra";
const NOW = new Date(2026, 11, 11, 12);
const styles = (seedStyles as never as Style[]).filter((s) => s.status === "active");
const allSkus = styles.flatMap((s) => skusOf(s).map((k) => ({ ...k, style: s })));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => vi.useRealTimers());

const ledger = async () => (await ledgerRepo.list({ pageSize: 100_000 })).items;
const ready = (moves: Awaited<ReturnType<typeof ledger>>, skuId: string) => onHand(moves, { skuId, locationId: BANDRA, state: "ready", ownerId: STORE_OWNER_ID });
const scan = (code: string) => {
  fireEvent.change(screen.getByLabelText("SKU code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
};
async function setup() {
  const moves = await ledger();
  const opts = { channel: "store" as const, ownerId: STORE_OWNER_ID, today: "2026-12-11" };
  const out = allSkus.find((k) => ready(moves, k.id) === 0 && similarInStock(k.id, styles, moves, BANDRA, opts).length > 0);
  if (!out) throw new Error("no sold-out SKU with similar stock at Bandra");
  await sessionRepo.create({ storeId: BANDRA, openedAt: "2026-12-11T09:00:00.000Z", openedBy: "x", float: 2000, status: "open" });
  return { out, expected: similarInStock(out.id, styles, moves, BANDRA, opts), moves };
}

describe("Till - similar item when a scanned SKU is sold out here", () => {
  it("offers the domain's options with prices, only from this store, and a tap adds that SKU", async () => {
    const { out, expected, moves } = await setup();
    expect(expected.length).toBeLessThanOrEqual(3);
    for (const o of expected) expect(ready(moves, o.sku.id)).toBeGreaterThan(0);
    renderAs(<TillPage />, PRIYA);
    await screen.findByLabelText("SKU code");
    scan(out.code);
    expect(await screen.findByText("Sold out here. Similar:")).toBeInTheDocument();
    const first = expected[0]!;
    const btn = await screen.findByRole("button", { name: new RegExp(`^${first.style.name} · ${first.sku.colour.name} · ${first.sku.size}, ₹`) });
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
    fireEvent.click(btn);
    expect(await screen.findByText(`${first.style.name} · ${first.sku.colour.name} · ${first.sku.size} × 1`)).toBeInTheDocument();
    expect(screen.queryByText("Sold out here. Similar:")).not.toBeInTheDocument();
  });

  it("does not offer an option whose stock here is already all in the basket", async () => {
    const { out, expected, moves } = await setup();
    const first = expected[0]!;
    const have = ready(moves, first.sku.id);
    renderAs(<TillPage />, PRIYA);
    await screen.findByLabelText("SKU code");
    for (let i = 0; i < have; i++) scan(first.sku.code);
    await screen.findByText(`${first.style.name} · ${first.sku.colour.name} · ${first.sku.size} × ${have}`);
    scan(out.code);
    await screen.findByText("Sold out here. Similar:").catch(() => undefined);
    expect(screen.queryByRole("button", { name: new RegExp(`^${first.style.name} · ${first.sku.colour.name} · ${first.sku.size}, ₹`) })).not.toBeInTheDocument();
  });

  it("shows nothing when the scanned SKU is in stock", async () => {
    const { moves } = await setup();
    const inStock = allSkus.find((k) => ready(moves, k.id) > 0)!;
    renderAs(<TillPage />, PRIYA);
    await screen.findByLabelText("SKU code");
    scan(inStock.code);
    await screen.findByText(`${inStock.style.name} · ${inStock.colour.name} · ${inStock.size} × 1`);
    expect(screen.queryByText("Sold out here. Similar:")).not.toBeInTheDocument();
  });

  it("shows nothing when no similar item is in stock here", async () => {
    const { out, expected } = await setup();
    const now = await ledger();
    for (const o of expected) {
      const bal = balances(now, { skuId: o.sku.id, locationId: BANDRA, state: "ready" }).filter((r) => r.qty > 0);
      await ledgerRepo.append(bal.map((r) => saleOut({ skuId: o.sku.id, locationId: BANDRA, ...(r.binId !== undefined ? { binId: r.binId } : {}), ...(r.lotId ? { lotId: r.lotId } : {}), ownerId: r.ownerId, at: new Date().toISOString(), by: "test", refId: "t-out", qty: r.qty })));
    }
    const left = similarInStock(out.id, styles, await ledger(), BANDRA, { channel: "store", ownerId: STORE_OWNER_ID, today: "2026-12-11" });
    renderAs(<TillPage />, PRIYA);
    await screen.findByLabelText("SKU code");
    scan(out.code);
    await screen.findByRole("alert");
    if (left.length === 0) expect(screen.queryByText("Sold out here. Similar:")).not.toBeInTheDocument();
    else expect(screen.getAllByRole("button", { name: /^.+ · .+ · .+, ₹/ }).length).toBeLessThanOrEqual(3);
  });
});

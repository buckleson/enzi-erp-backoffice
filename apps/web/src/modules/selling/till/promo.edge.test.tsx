// S-G.8 edges: offers + early access at the till (ADR-037) — useSell with the seeded offers, GST on the net, returns of a
// Buy 2 get 1 basket, double click, roles, the till page (no manual discount) and the receipt.
import { skusOf, type Style } from "@enzi/domain/product/style";
import type { Customer } from "@enzi/domain/sales/customer";
import { onHand } from "@enzi/domain/stock/ledger";
import { fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import seedStyles from "@/src/data/seed/stock/styles.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { styleRepo } from "@/src/modules/stock/styles/data";
import { creditRepo, pointsRepo } from "../customers/data";
import { promotionRepo } from "../promotions/data";
import { creditNoteRepo, taxInvoiceRepo } from "../tax-invoices/data";
import { ALL, saleRepo, sessionRepo, useSell, type SellInput } from "./data";
import { useCounterReturn } from "./returns";
import { SaleView } from "./sale-view";
import { TillPage } from "./till-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const FOUNDER = "usr-sujith";
const PRIYA = "usr-priya"; // store, Bandra
const NEHA = "usr-neha"; // support
const ANIL = "usr-anil"; // auditor
const BANDRA = "loc-store-bandra";
const KHAN = "loc-store-khan";
const REFUSED = "You can sell only at your own store";
const styles = seedStyles as never as Style[];
const skusOfStyle = (code: string) => {
  const s = styles.find((x) => x.code === code)!;
  return skusOf(s).map((k) => ({ ...k, style: s }));
};
const TEES = skusOfStyle("pace-tee"); // MRP 2499, member 2299; seeded "Buy 2 get 1 free on tees" is live on 2026-12-11
const BASE_LAYER = skusOfStyle("base-layer")[0]!; // MRP 2799 (18% GST); with ENZI10 2519.1 (5%)
const HOODIE = skusOfStyle("shift-hoodie")[0]!; // MRP 4499
const MEMBER: Customer = { id: "cus-001", phone: "+919800010001", addresses: [], member: { joinedAt: "2026-01-06", via: "online", otpVerifiedAt: "2026-01-06", tier: "founding", consent: { whatsapp: true, email: true }, preferredChannel: "email" } };
const GUEST: Customer = { ...MEMBER, member: undefined };
const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n: number) => Math.round(n * 100) / 100;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 11, 12) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ledger = async () => (await ledgerRepo.list({ pageSize: 100_000 })).items;
const readyAt = (moves: Awaited<ReturnType<typeof ledger>>, skuId: string, at: string) => onHand(moves, { skuId, locationId: at, state: "ready", ownerId: "co-in" });
/** Makes sure each SKU has at least `qty` ready at the store, and opens the till. */
async function ready(store: string, skuIds: string[], qty = 10) {
  const moves = await ledger();
  const add = skuIds.filter((id) => readyAt(moves, id, store) < qty);
  if (add.length) await ledgerRepo.append(add.map((skuId) => ({ at: new Date().toISOString(), skuId, locationId: store, state: "ready" as const, ownerId: "co-in", qty, kind: "opening" as const, by: "test", refId: "t" })));
  await sessionRepo.create({ storeId: store, openedAt: "2026-12-11T03:30:00.000Z", openedBy: "x", float: 2000, status: "open" });
}
const hooks = (userId: string) => {
  localStorage.setItem(SESSION_KEY, userId);
  return renderHook(() => ({ sell: useSell(), ret: useCounterReturn() }), { wrapper: AppProviders }).result.current;
};
const counts = async () => ({
  moves: (await ledger()).length,
  sales: (await saleRepo.list(ALL)).total,
  invoices: (await taxInvoiceRepo.list(ALL)).total,
  points: (await pointsRepo.list(ALL)).total,
  credit: (await creditRepo.list(ALL)).total,
});
const card = (amount: number): SellInput["tenders"] => [{ method: "card", amount }];
const saleTotal = (lines: { unitPrice: number; qty: number }[]) => r2(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
const one = (skuId: string, n = 1) => ({ skuId, reason: "defect" as const, ready: n, rework: 0, rejected: 0 });
const tee = TEES[0]!;
const label = (k: (typeof TEES)[number]) => `${k.style.name} · ${k.colour.name} · ${k.size}`;
const SCOPED = { id: "promo-tees10", name: "TEES10", kind: "code" as const, pct: 10, code: "TEES10", styleCodes: ["pace-tee"], startsOn: "2026-12-01", endsOn: "2026-12-31" };

describe("useSell with the seeded offers", () => {
  it("3 tees, card exactly the discounted 4998: one free, the invoice total equals the receipt total, GST split on the net", async () => {
    await ready(BANDRA, [tee.id]);
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 3 }], tenders: card(4998) });
    if (!res.ok) throw new Error(res.error);
    expect(res.sale.lines).toEqual([{ skuId: tee.id, qty: 3, unitPrice: 1666, listPrice: 2499, promotionId: "promo-tees-b2g1" }]);
    expect(res.sale.changeGiven).toBe(0);
    expect(res.invoice.totals.total).toBe(saleTotal(res.sale.lines));
    const [line] = res.invoice.lines;
    expect(line).toMatchObject({ qty: 3, rate: 5, total: 4998 });
    expect(r2(line!.taxable + line!.cgst + line!.sgst + line!.igst)).toBe(4998);
  });

  it("card at the old MRP total (7497) is refused and nothing is written", async () => {
    await ready(BANDRA, [tee.id]);
    const before = await counts();
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 3 }], tenders: card(7497) });
    expect(res.ok).toBe(false);
    expect(await counts()).toEqual(before);
  });

  it("GST slab follows the net: base layer at MRP 2799 is 18%, with ENZI10 (2519.1) it is 5%", async () => {
    await ready(BANDRA, [BASE_LAYER.id]);
    const h = hooks(PRIYA);
    const mrp = await h.sell({ storeId: BANDRA, lines: [{ skuId: BASE_LAYER.id, qty: 1 }], tenders: card(2799) });
    if (!mrp.ok) throw new Error(mrp.error);
    expect(mrp.invoice.lines[0]!.rate).toBe(18);
    const off = await h.sell({ storeId: BANDRA, lines: [{ skuId: BASE_LAYER.id, qty: 1 }], tenders: card(2519.1), code: "enzi10" });
    if (!off.ok) throw new Error(off.error);
    expect(off.sale.lines[0]).toMatchObject({ unitPrice: 2519.1, listPrice: 2799, promotionId: "promo-enzi10" });
    expect(off.invoice.lines[0]).toMatchObject({ rate: 5, total: 2519.1 });
    expect(off.invoice.totals.total).toBe(2519.1);
  });

  it("ENZI10 + Buy 2 get 1 in one basket with a hoodie: invoice total = receipt total, 18% on the hoodie, 5% on the tees", async () => {
    await ready(BANDRA, [TEES[0]!.id, TEES[1]!.id, HOODIE.id]);
    const res = await hooks(PRIYA).sell({
      storeId: BANDRA,
      lines: [{ skuId: TEES[0]!.id, qty: 2 }, { skuId: TEES[1]!.id, qty: 1 }, { skuId: HOODIE.id, qty: 1 }],
      tenders: [{ method: "cash", amount: 10_000 }],
      code: " ENZI10 ",
    });
    if (!res.ok) throw new Error(res.error);
    const total = saleTotal(res.sale.lines);
    expect(total).toBe(r2(4998 + 4049.1));
    expect(res.sale.changeGiven).toBe(r2(10_000 - total));
    expect(res.invoice.totals.total).toBe(total);
    expect(res.sale.lines.find((l) => l.skuId === HOODIE.id)).toMatchObject({ unitPrice: 4049.1, promotionId: "promo-enzi10" });
    expect(res.invoice.lines.map((l) => l.rate)).toEqual([5, 5, 18]);
  });

  it("UPI exactly the offer total is accepted; UPI at MRP is refused (UPI gives no change)", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const h = hooks(PRIYA);
    expect(await h.sell({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: [{ method: "upi", amount: 4499 }], code: "ENZI10" })).toMatchObject({ ok: false });
    const res = await h.sell({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: [{ method: "upi", amount: 4049.1 }], code: "ENZI10" });
    if (!res.ok) throw new Error(res.error);
    expect(res.sale.tenders[0]).toMatchObject({ method: "upi", amount: 4049.1 });
  });

  it("a live code for other styles sells at the normal price; on a matching item it applies", async () => {
    await ready(BANDRA, [HOODIE.id, TEES[1]!.id]);
    const created = await promotionRepo.create(SCOPED);
    const h = hooks(PRIYA);
    const off = await h.sell({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(4499), code: "TEES10" });
    expect(off.ok && off.sale.lines[0]).toEqual({ skuId: HOODIE.id, qty: 1, unitPrice: 4499 });
    const on = await h.sell({ storeId: BANDRA, lines: [{ skuId: TEES[1]!.id, qty: 1 }], tenders: card(2249.1), code: "tees10" });
    expect(on.ok && on.sale.lines[0]).toMatchObject({ unitPrice: 2249.1, promotionId: created.id });
  });

  it("a wrong code still sells at full price (the code is not an error for the sale)", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(4499), code: "ENZI 10" });
    expect(res.ok && res.sale.lines[0]).toEqual({ skuId: HOODIE.id, qty: 1, unitPrice: 4499 });
  });
});

describe("early access", () => {
  const launch = async (launchOn: string) => styleRepo.update(tee.style.id, { launchOn } as never);

  it("a guest is refused inside the window with the sentence, nothing is written; a member may buy", async () => {
    await ready(BANDRA, [tee.id]);
    await launch("2026-12-12");
    const h = hooks(PRIYA);
    const before = await counts();
    expect(await h.sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 1 }], tenders: card(2499), customer: GUEST })).toEqual({
      ok: false,
      error: `${label(tee)} launches on 2026-12-12; until then only members can buy it`,
    });
    expect(await h.sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 1 }], tenders: card(2499) })).toMatchObject({ ok: false });
    expect(await counts()).toEqual(before);
    const m = await h.sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 1 }], tenders: card(2299), customer: MEMBER });
    expect(m.ok).toBe(true);
  });

  it("on launch day everyone may buy", async () => {
    await ready(BANDRA, [tee.id]);
    await launch("2026-12-11");
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 1 }], tenders: card(2499) });
    expect(res.ok).toBe(true);
  });
});

describe("returns of an offer basket", () => {
  it("a partial return of 3 tees (one free) credits each unit's stored net, 1 then 2, exact in total", async () => {
    await ready(BANDRA, [tee.id]);
    const h = hooks(PRIYA);
    const res = await h.sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 3 }], tenders: card(4998), customer: MEMBER });
    if (!res.ok) throw new Error(res.error);
    const a = await h.ret({ saleId: res.sale.id, lines: [one(tee.id)] });
    if (!a.ok) throw new Error(a.error);
    expect(a.amount).toBe(1666);
    expect(a.creditNote.totals.total).toBe(1666);
    const b = await h.ret({ saleId: res.sale.id, lines: [one(tee.id, 2)] });
    if (!b.ok) throw new Error(b.error);
    expect(r2(a.amount + b.amount)).toBe(4998);
  });

  it("mixed sizes: returning 'the free one' credits its stored net (never the MRP, never more than paid)", async () => {
    const [s, m, l] = TEES;
    await ready(BANDRA, [s!.id, m!.id, l!.id]);
    const h = hooks(PRIYA);
    const res = await h.sell({ storeId: BANDRA, lines: [{ skuId: s!.id, qty: 1 }, { skuId: m!.id, qty: 1 }, { skuId: l!.id, qty: 1 }], tenders: card(4998), customer: MEMBER });
    if (!res.ok) throw new Error(res.error);
    const stored = res.sale.lines.find((x) => x.skuId === l!.id)!.unitPrice;
    const ret = await h.ret({ saleId: res.sale.id, lines: [one(l!.id)] });
    if (!ret.ok) throw new Error(ret.error);
    expect(ret.amount).toBe(stored);
    expect(ret.amount).toBeLessThan(2499);
    expect((await creditNoteRepo.get(ret.creditNote.id))!.totals.total).toBe(stored);
  });

  it("no unit of a Buy 2 get 1 basket is stored at net 0: the free piece is spread, so a return never credits 0", async () => {
    const [s, m, l] = TEES;
    await ready(BANDRA, [s!.id, m!.id, l!.id]);
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: s!.id, qty: 2 }, { skuId: m!.id, qty: 2 }, { skuId: l!.id, qty: 2 }], tenders: card(9996) });
    if (!res.ok) throw new Error(res.error);
    expect(res.sale.lines.every((x) => x.unitPrice > 0 && x.unitPrice < 2499)).toBe(true);
    expect(saleTotal(res.sale.lines)).toBe(9996);
  });
});

describe("double click and roles", () => {
  it("two clicks on Take payment with the same code give one sale and one invoice", async () => {
    await ready(BANDRA, [tee.id]);
    const h = hooks(PRIYA);
    const before = await counts();
    const input = { storeId: BANDRA, lines: [{ skuId: tee.id, qty: 3 }], tenders: card(4998), code: "ENZI10" };
    const [a, b] = await Promise.all([h.sell(input), h.sell(input)]);
    expect(a.ok && b.ok && a.sale.id === b.sale.id).toBe(true);
    const after = await counts();
    expect(after.sales).toBe(before.sales + 1);
    expect(after.invoices).toBe(before.invoices + 1);
  });

  it("founder sells with an offer at any store; support and auditor are refused and nothing is written", async () => {
    await ready(KHAN, [HOODIE.id]);
    const f = await hooks(FOUNDER).sell({ storeId: KHAN, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(4049.1), code: "ENZI10" });
    if (!f.ok) throw new Error(f.error);
    expect(f.invoice.lines[0]!.igst + f.invoice.lines[0]!.cgst + f.invoice.lines[0]!.sgst).toBeGreaterThan(0);
    const before = await counts();
    for (const u of [NEHA, ANIL]) {
      expect(await hooks(u).sell({ storeId: KHAN, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(4049.1), code: "ENZI10" })).toEqual({ ok: false, error: REFUSED });
    }
    expect(await hooks(PRIYA).sell({ storeId: KHAN, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(4049.1), code: "ENZI10" })).toEqual({ ok: false, error: REFUSED });
    expect(await counts()).toEqual(before);
  });
});

describe("till page", () => {
  const addByCode = async (code: string) => {
    fireEvent.change(await screen.findByLabelText("SKU code"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  };
  const clean = () => {
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  };

  it("has an offer code field and no manual discount input anywhere", async () => {
    await ready(BANDRA, [tee.id]);
    renderAs(<TillPage />, PRIYA);
    expect(await screen.findByLabelText("Offer code")).toBeInTheDocument();
    expect(screen.queryByLabelText(/discount/i)).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    const boxes = screen.getAllByRole("textbox").map((b) => b.id);
    expect(boxes.some((id) => /discount/i.test(id))).toBe(false);
    clean();
  });

  it("3 tees: the line shows the MRP struck and the offer name, total 4998, no NaN or undefined", async () => {
    await ready(BANDRA, [tee.id]);
    renderAs(<TillPage />, PRIYA);
    for (let k = 0; k < 3; k++) await addByCode(tee.code);
    expect(await screen.findByText(`Total ${fmt(4998)}`)).toBeInTheDocument();
    expect(screen.getByText(`MRP ${fmt(2499)}`).tagName).toBe("S");
    expect(screen.getByText(/Buy 2 get 1 free on tees/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take payment" })).toBeEnabled();
    clean();
  });

  it("2 tees: no offer shown, total at MRP", async () => {
    await ready(BANDRA, [tee.id]);
    renderAs(<TillPage />, PRIYA);
    for (let k = 0; k < 2; k++) await addByCode(tee.code);
    expect(await screen.findByText(`Total ${fmt(4998)}`)).toBeInTheDocument();
    expect(screen.queryByText(/Buy 2 get 1/)).toBeNull();
    expect(screen.queryByText(/^MRP /)).toBeNull();
  });

  it("an early-access style for a walk-in shows the refusal as an alert and disables Take payment", async () => {
    await ready(BANDRA, [tee.id]);
    await styleRepo.update(tee.style.id, { launchOn: "2026-12-12" } as never);
    renderAs(<TillPage />, PRIYA);
    await addByCode(tee.code);
    expect(await screen.findByText(`${label(tee)} launches on 2026-12-12; until then only members can buy it`)).toHaveAttribute("role", "alert");
    expect(screen.getByRole("button", { name: "Take payment" })).toBeDisabled();
    clean();
  });

  it("an early-access refusal shows the total as a dash, never ₹0.00", async () => {
    await ready(BANDRA, [tee.id]);
    await styleRepo.update(tee.style.id, { launchOn: "2026-12-12" } as never);
    renderAs(<TillPage />, PRIYA);
    await addByCode(tee.code);
    expect(await screen.findByText("Total —")).toBeInTheDocument();
    expect(screen.queryByText(`Total ${fmt(0)}`)).toBeNull();
  });

  it("a live code for other styles says it doesn't apply, keeps the normal price, and Take payment stays enabled", async () => {
    await ready(BANDRA, [HOODIE.id]);
    await promotionRepo.create(SCOPED);
    renderAs(<TillPage />, PRIYA);
    await addByCode(HOODIE.code);
    fireEvent.change(await screen.findByLabelText("Offer code"), { target: { value: " tees10 " } });
    expect(await screen.findByText("Code TEES10 doesn't apply to these items.")).toHaveAttribute("role", "alert");
    expect(screen.getByText(`Total ${fmt(4499)}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take payment" })).toBeEnabled();
    expect(screen.queryByText(/is not valid today/)).toBeNull();
  });

  it("a code in lower case with spaces prices the basket and shows no error", async () => {
    await ready(BANDRA, [HOODIE.id]);
    renderAs(<TillPage />, PRIYA);
    await addByCode(HOODIE.code);
    fireEvent.change(await screen.findByLabelText("Offer code"), { target: { value: "  enzi10 " } });
    expect(await screen.findByText(`Total ${fmt(4049.1)}`)).toBeInTheDocument();
    expect(screen.queryByText(/is not valid today/)).toBeNull();
  });
});

describe("receipt", () => {
  it("a Buy 2 get 1 receipt shows the MRP struck, the offer, the net and 'You saved' one tee", async () => {
    await ready(BANDRA, [tee.id]);
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 3 }], tenders: card(4998) });
    if (!res.ok) throw new Error(res.error);
    renderAs(<SaleView id={res.sale.id} />, PRIYA);
    const saved = await screen.findByText("You saved");
    expect(saved.closest("tr")).toHaveTextContent(fmt(2499));
    expect(screen.getByText(`MRP ${fmt(2499)}`).tagName).toBe("S");
    expect(screen.getByText(/Buy 2 get 1 free on tees/)).toBeInTheDocument();
    expect(screen.getAllByText(fmt(4998)).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/NaN|undefined/);
  });

  it("a member-price sale (no listPrice) shows no struck MRP and no 'You saved'", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await hooks(PRIYA).sell({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: card(3999), customer: MEMBER });
    if (!res.ok) throw new Error(res.error);
    expect(res.sale.lines[0]).toEqual({ skuId: HOODIE.id, qty: 1, unitPrice: 3999 });
    renderAs(<SaleView id={res.sale.id} />, PRIYA);
    expect(await screen.findByText(res.sale.number)).toBeInTheDocument();
    expect(screen.queryByText("You saved")).toBeNull();
    expect(screen.queryByText(/^MRP /)).toBeNull();
    expect(document.body.textContent).not.toMatch(/NaN|undefined/);
  });

  it("a stored sale whose offer was since deleted still reads 'Offer', and a listPrice equal to the net is not struck", async () => {
    const row = await saleRepo.create({
      number: "BD-T-9001",
      storeId: BANDRA,
      sessionId: "ses-x",
      at: "2026-12-11T06:30:00.000Z",
      lines: [
        { skuId: tee.id, qty: 1, unitPrice: 2000, listPrice: 2499, promotionId: "promo-gone" },
        { skuId: HOODIE.id, qty: 1, unitPrice: 4499, listPrice: 4499 },
      ],
      tenders: [{ method: "card", amount: 6499 }],
      changeGiven: 0,
    });
    renderAs(<SaleView id={row.id} />, PRIYA);
    expect(await screen.findByText("Offer")).toBeInTheDocument();
    expect(screen.getAllByText(/^MRP /)).toHaveLength(1);
    await waitFor(() => expect(screen.getByText("You saved").closest("tr")).toHaveTextContent(fmt(499)));
    expect(document.body.textContent).not.toMatch(/NaN|undefined/);
  });
});

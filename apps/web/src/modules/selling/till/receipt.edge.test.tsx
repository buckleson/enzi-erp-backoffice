// S-G.13 edges: the e-receipt written to the outbox after a till sale — who gets one, one per sale (not per day),
// a double click or re-render writes once, a refused sale or a later return writes no receipt, net amount with paise,
// the link, and the customer's Messages panel lists it.
import { skusOf, type Style } from "@enzi/domain/product/style";
import type { Customer } from "@enzi/domain/sales/customer";
import { onHand } from "@enzi/domain/stock/ledger";
import { renderHook, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import seedStyles from "@/src/data/seed/stock/styles.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { styleRepo } from "@/src/modules/stock/styles/data";
import { messageRepo } from "../messages/data";
import { MessagesPanel } from "../messages/messages-panel";
import { ALL, saleRepo, sessionRepo, useSell, type SellInput } from "./data";
import { useCounterReturn } from "./returns";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const PRIYA = "usr-priya"; // store, Bandra
const BANDRA = "loc-store-bandra";
const KHAN = "loc-store-khan";
const styles = seedStyles as never as Style[];
const skusOfStyle = (code: string) => {
  const s = styles.find((x) => x.code === code)!;
  return skusOf(s).map((k) => ({ ...k, style: s }));
};
const TEES = skusOfStyle("pace-tee"); // seeded "Buy 2 get 1 free on tees" is live on 2026-12-11
const tee = TEES[0]!;
const HOODIE = skusOfStyle("shift-hoodie")[0]!; // MRP 4499, member 3999
const BASE_LAYER = skusOfStyle("base-layer")[0]!; // MRP 2799, no member price; with ENZI10 2519.1
const member = (consent: { whatsapp: boolean; email: boolean }, preferredChannel: "whatsapp" | "email" = "whatsapp", email?: string): Customer => ({
  id: "cus-001",
  phone: "+919800010001",
  addresses: [],
  ...(email ? { email } : {}),
  member: { joinedAt: "2026-01-06", via: "online", otpVerifiedAt: "2026-01-06", tier: "member", consent, preferredChannel },
});
const WA = member({ whatsapp: true, email: false });
const NOT_MEMBER: Customer = { id: "cus-001", phone: "+919800010001", email: "a@b.in", addresses: [] };
const r2 = (n: number) => Math.round(n * 100) / 100;
const saleTotal = (lines: { unitPrice: number; qty: number }[]) => r2(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
const cash = (amount = 20_000): SellInput["tenders"] => [{ method: "cash", amount }];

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

async function ready(store: string, skuIds: string[], qty = 10) {
  const moves = (await ledgerRepo.list({ pageSize: 100_000 })).items;
  const add = skuIds.filter((skuId) => onHand(moves, { skuId, locationId: store, state: "ready", ownerId: "co-in" }) < qty);
  if (add.length) await ledgerRepo.append(add.map((skuId) => ({ at: new Date().toISOString(), skuId, locationId: store, state: "ready" as const, ownerId: "co-in", qty, kind: "opening" as const, by: "test", refId: "t" })));
  await sessionRepo.create({ storeId: store, openedAt: "2026-12-11T03:30:00.000Z", openedBy: "x", float: 2000, status: "open" });
}
const mount = (userId = PRIYA) => {
  localStorage.setItem(SESSION_KEY, userId);
  return renderHook(() => ({ sell: useSell(), ret: useCounterReturn() }), { wrapper: AppProviders });
};
const receipts = async () => (await messageRepo.list({ pageSize: 100_000 })).items.filter((m) => m.event === "receipt");
const allMessages = async () => (await messageRepo.list({ pageSize: 100_000 })).items;
const hoodie = (customer?: Customer): SellInput => ({ storeId: BANDRA, lines: [{ skuId: HOODIE.id, qty: 1 }], tenders: cash(), ...(customer ? { customer } : {}) });

describe("who gets a receipt after a till sale", () => {
  it("a member with WhatsApp consent: one WhatsApp receipt with the sale number, net amount and link", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(hoodie(WA));
    if (!res.ok) throw new Error(res.error);
    const rows = await receipts();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ channel: "whatsapp", customerId: "cus-001", refType: "pos-sale", refId: res.sale.id, at: res.sale.at, status: "demo – not sent" });
    expect(rows[0]!.text).toBe(`Thanks for shopping at ENZI. Your receipt ${res.sale.number} of ${fmt(saleTotal(res.sale.lines))}: ${window.location.origin}/selling/sales/view/?id=${encodeURIComponent(res.sale.id)}`);
  });

  it("a member with email consent and an address: one email receipt", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(hoodie(member({ whatsapp: false, email: true }, "email", "a@b.in")));
    expect(res.ok).toBe(true);
    expect((await receipts()).map((m) => m.channel)).toEqual(["email"]);
  });

  it.each([
    ["no customer (guest sale)", undefined],
    ["a customer attached but not a member", NOT_MEMBER],
    ["a member with no consent", member({ whatsapp: false, email: false })],
    ["a member preferring email with email consent but no address", member({ whatsapp: true, email: true }, "email")],
    ["a member preferring WhatsApp with only email consent", member({ whatsapp: false, email: true }, "whatsapp", "a@b.in")],
  ] as [string, Customer | undefined][])("%s: the sale goes through and no receipt is written", async (_n, customer) => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(hoodie(customer));
    expect(res.ok).toBe(true);
    expect(await receipts()).toHaveLength(0);
  });
});

describe("repeat sends", () => {
  it("two sales on one day for the same customer give two receipts, one per sale", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const { sell } = mount().result.current;
    const a = await sell(hoodie(WA));
    const b = await sell({ ...hoodie(WA), tenders: cash(19_999) }); // a different basket key, a second real sale
    if (!a.ok || !b.ok) throw new Error("sale refused");
    expect(a.sale.id).not.toBe(b.sale.id);
    const rows = await receipts();
    expect(rows.map((m) => m.refId).sort()).toEqual([a.sale.id, b.sale.id].sort());
    expect(rows.find((m) => m.refId === b.sale.id)!.text).toContain(b.sale.number);
  });

  it("the same basket rung up twice in a row (not a double click) is two sales and two receipts", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const { sell } = mount().result.current;
    const a = await sell(hoodie(WA));
    const b = await sell(hoodie(WA));
    expect(a.ok && b.ok).toBe(true);
    expect(await receipts()).toHaveLength(2);
  });

  it("a double click gives one sale and one receipt", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const { sell } = mount().result.current;
    const [a, b] = await Promise.all([sell(hoodie(WA)), sell(hoodie(WA))]);
    expect(a).toEqual(b);
    expect((await saleRepo.list(ALL)).items.filter((s) => s.customerId === "cus-001")).toHaveLength(1);
    expect(await receipts()).toHaveLength(1);
  });

  it("a re-render after the sale writes nothing more", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const h = mount();
    await h.result.current.sell(hoodie(WA));
    h.rerender();
    h.rerender();
    expect(await receipts()).toHaveLength(1);
  });

  it("a receipt for one customer then a sale to another: each receipt carries its own sale and customer", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const { sell } = mount().result.current;
    const other: Customer = { ...member({ whatsapp: false, email: true }, "email", "z@b.in"), id: "cus-002", phone: "+919800010002" };
    const [a, b] = await Promise.all([sell(hoodie(WA)), sell(hoodie(other))]);
    if (!a.ok || !b.ok) throw new Error("sale refused");
    const rows = await receipts();
    expect(rows.find((m) => m.customerId === "cus-001")).toMatchObject({ refId: a.sale.id, channel: "whatsapp" });
    expect(rows.find((m) => m.customerId === "cus-002")).toMatchObject({ refId: b.sale.id, channel: "email" });
    expect(rows.find((m) => m.customerId === "cus-002")!.text).toContain(b.sale.number);
  });
});

describe("message content", () => {
  it("an offer basket with paise (ENZI10 base layer + Buy 2 get 1 tees): the amount is the net total, equal to the invoice", async () => {
    await ready(BANDRA, [TEES[0]!.id, TEES[1]!.id, BASE_LAYER.id]);
    const res = await mount().result.current.sell({
      storeId: BANDRA,
      lines: [{ skuId: TEES[0]!.id, qty: 2 }, { skuId: TEES[1]!.id, qty: 1 }, { skuId: BASE_LAYER.id, qty: 1 }],
      tenders: cash(),
      code: "ENZI10",
      customer: WA,
    });
    if (!res.ok) throw new Error(res.error);
    const total = saleTotal(res.sale.lines);
    expect(total).toBe(res.invoice.totals.total);
    expect(Number.isInteger(total)).toBe(false);
    const [row] = await receipts();
    expect(row!.text).toContain(`of ${fmt(total)}:`);
    expect(row!.text).toMatch(/of ₹[\d,]+\.\d{2}:/);
  });

  it("the amount is not the cash tendered and not the list price", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell({ ...hoodie(WA), code: "ENZI10" });
    if (!res.ok) throw new Error(res.error);
    const t = (await receipts())[0]!.text;
    expect(t).toContain(`of ${fmt(saleTotal(res.sale.lines))}:`);
    expect(t).not.toContain("₹20,000");
    expect(t).not.toContain("₹4,499:");
  });

  it("the link is absolute (origin + app route with a trailing slash) and the text has no undefined/NaN", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(hoodie(WA));
    if (!res.ok) throw new Error(res.error);
    const t = (await receipts())[0]!.text;
    const link = t.slice(t.indexOf(": ") + 2);
    expect(link).toBe(`${window.location.origin}/selling/sales/view/?id=${encodeURIComponent(res.sale.id)}`);
    expect(link).toMatch(/^https?:\/\//);
    expect(t).not.toMatch(/undefined|NaN|null/);
  });

  it("rung up on the Pages build at the till, the link keeps the basePath", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/enzi-erp-backoffice");
    try {
      await ready(BANDRA, [HOODIE.id]);
      const res = await mount().result.current.sell(hoodie(WA));
      if (!res.ok) throw new Error(res.error);
      expect((await receipts())[0]!.text).toContain(`: ${window.location.origin}/enzi-erp-backoffice/selling/sales/view/?id=${encodeURIComponent(res.sale.id)}`);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("edge sales", () => {
  it.each([
    ["cash under the total", { ...hoodie(WA), tenders: cash(1) }],
    ["card over the total", { ...hoodie(WA), tenders: [{ method: "card" as const, amount: 99_999 }] }],
    ["at another store's till", { ...hoodie(WA), storeId: KHAN }],
  ] as [string, SellInput][])("a refused sale (%s) writes no receipt", async (_n, input) => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(input);
    expect(res.ok).toBe(false);
    expect(await allMessages()).toHaveLength(0);
  });

  it("an early-access refusal writes no message", async () => {
    await ready(BANDRA, [tee.id]);
    await styleRepo.update(tee.style.id, { launchOn: "2026-12-12" } as never);
    const res = await mount().result.current.sell({ storeId: BANDRA, lines: [{ skuId: tee.id, qty: 1 }], tenders: cash(), customer: NOT_MEMBER });
    expect(res.ok).toBe(false);
    expect(await allMessages()).toHaveLength(0);
  });

  it("a sale returned later: the return writes no second receipt", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const h = mount().result.current;
    const res = await h.sell(hoodie(WA));
    if (!res.ok) throw new Error(res.error);
    const ret = await h.ret({ saleId: res.sale.id, lines: [{ skuId: HOODIE.id, reason: "defect" as const, ready: 1, rework: 0, rejected: 0 }] });
    if (!ret.ok) throw new Error(ret.error);
    expect(await receipts()).toHaveLength(1);
  });
});

describe("Messages panel", () => {
  it("lists the receipt on the customer's messages with its channel and no undefined/NaN", async () => {
    await ready(BANDRA, [HOODIE.id]);
    const res = await mount().result.current.sell(hoodie(WA));
    if (!res.ok) throw new Error(res.error);
    renderAs(<MessagesPanel customerId="cus-001" />);
    const text = (await receipts())[0]!.text;
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp ·/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("a stored receipt row passes the outbox schema (read back after a reload)", async () => {
    await messageRepo.create({ at: "2026-12-11T06:30:00.000Z", customerId: "cus-001", channel: "email", event: "receipt", text: "Thanks for shopping at ENZI. Your receipt BD-R-0009 of ₹1,234.50: /selling/sales/view/?id=sale-9", refType: "pos-sale", refId: "sale-9", status: "demo – not sent" });
    expect(await receipts()).toHaveLength(1);
    renderAs(<MessagesPanel customerId="cus-001" refId="sale-9" />);
    expect(await screen.findByText(/BD-R-0009 of ₹1,234.50/)).toBeInTheDocument();
  });
});

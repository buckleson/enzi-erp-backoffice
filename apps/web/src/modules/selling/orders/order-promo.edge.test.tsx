// Run with TZ=Asia/Kolkata: the hook takes "today" from the local clock.
import type { Style } from "@enzi/domain/product/style";
import type { Promotion } from "@enzi/domain/sales/promotion";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import seed from "@/src/data/seed/selling/orders.json";
import shippedSeed from "@/src/data/seed/selling/orders-shipped.json";
import promoSeed from "@/src/data/seed/selling/promotions.json";
import styleSeed from "@/src/data/seed/stock/styles.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { customerRepo } from "../customers/data";
import { promotionRepo } from "../promotions/data";
import { codeProblem, orderRepo, priceWebLines, useCreateOrder, type NewOrder } from "./data";
import { OrderForm } from "./order-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const clock = (iso: string) => {
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
};
beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  clock("2026-12-12T09:00:00Z"); // 14:30 IST, 2026-12-12
});
afterEach(() => vi.useRealTimers());

const STYLES = styleSeed as unknown as Style[];
const PROMOS = promoSeed as unknown as Promotion[];
const PACE = STYLES.find((s) => s.code === "pace-tee")!;
const TEE = (size: string, colour = "ember") => `sku-pace-tee-${colour}-${size.toLowerCase()}`;
const HOODIE_M = "sku-shift-hoodie-bone-m";
const whole = (x: number) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;
const promo = (over: Partial<Promotion> & Pick<Promotion, "id" | "kind">): Promotion => ({ name: over.id, pct: 10, styleCodes: [], startsOn: "2026-12-01", endsOn: "2027-12-31", ...over });

describe("codeProblem", () => {
  const today = "2026-12-12";
  it("blank, empty and spaces-only codes are no problem", () => {
    for (const c of [undefined, "", "   ", "\t"]) expect(codeProblem(PROMOS, c, today)).toBeUndefined();
  });
  it("matches whatever the case and outer spaces", () => {
    for (const c of ["ENZI10", "enzi10", " EnZi10 ", "\tenzi10\n"]) expect(codeProblem(PROMOS, c, today)).toBeUndefined();
  });
  it("inner spaces are a different code, and the message quotes the trimmed code", () => {
    expect(codeProblem(PROMOS, " ENZI 10 ", today)).toBe("We do not know the offer code ENZI 10.");
  });
  it("only code-kind promotions answer to a code", () => {
    const p = [promo({ id: "drop", kind: "price-drop", code: "SALE" })];
    expect(codeProblem(p, "SALE", today)).toMatch(/do not know/);
  });
  it("start and end days are both included; the day before and the day after are refused", () => {
    const p = [promo({ id: "c", kind: "code", code: "X", startsOn: "2026-12-12", endsOn: "2026-12-14" })];
    expect(codeProblem(p, "x", "2026-12-11")).toBe("The offer code x starts on 2026-12-12.");
    expect(codeProblem(p, "x", "2026-12-12")).toBeUndefined();
    expect(codeProblem(p, "x", "2026-12-14")).toBeUndefined();
    expect(codeProblem(p, "x", "2026-12-15")).toBe("The offer code x ended on 2026-12-14.");
  });
  it("a code reused for a new, live campaign is accepted even if an older campaign with it has ended", () => {
    const p = [promo({ id: "old", kind: "code", code: "FEST", startsOn: "2025-10-01", endsOn: "2025-10-31" }), promo({ id: "new", kind: "code", code: "FEST", startsOn: "2026-12-01", endsOn: "2026-12-31" })];
    expect(codeProblem(p, "FEST", today)).toBeUndefined();
  });
});

describe("priceWebLines", () => {
  const ctx = { today: "2026-12-12", member: false };
  it("leaves out unknown SKUs and prices nothing on an empty cart", () => {
    expect(priceWebLines([], STYLES, PROMOS, ctx)).toEqual({ lines: [], discount: 0 });
    expect(priceWebLines([{ skuId: "sku-nope", qty: 1 }], STYLES, PROMOS, ctx).lines).toEqual([]);
  });
  it("ADR-037: listPrice is always the MRP; a member with no better offer pays the member price with no promotion", () => {
    const m = priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, [], { ...ctx, member: true }).lines[0];
    expect(m).toEqual({ skuId: TEE("M"), qty: 1, unitPrice: 2299 }); // no offer won: no listPrice, no promotion
    expect(priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, [], ctx).lines[0]).toEqual({ skuId: TEE("M"), qty: 1, unitPrice: 2499 });
    const offer = priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, PROMOS, { ...ctx, member: true, code: "ENZI10" }).lines[0];
    expect(offer).toMatchObject({ listPrice: 2499, unitPrice: 2249.1, promotionId: "promo-enzi10" }); // offer won: listPrice = MRP
  });
  it("ADR-037: a price drop never stacks on the member price - the lower of the two wins, worked out on the MRP", () => {
    const at = { today: "2026-12-20", member: true }; // hoodie drop 20% is live from 17 Dec
    const l = priceWebLines([{ skuId: HOODIE_M, qty: 1 }], STYLES, PROMOS, at).lines[0];
    expect(l).toMatchObject({ listPrice: 4499, unitPrice: 3599.2, promotionId: "promo-hoodie-drop" }); // not 3999 x 0.8 = 3199.2
    const small = [promo({ id: "drop-5", kind: "price-drop", pct: 5, styleCodes: ["shift-hoodie"] })];
    const m = priceWebLines([{ skuId: HOODIE_M, qty: 1 }], STYLES, small, at).lines[0];
    expect(m).toEqual({ skuId: HOODIE_M, qty: 1, unitPrice: 3999 }); // 4274.05 loses to the member price
  });
  it("ADR-037: a tie between the member price and an offer goes to the member price (no promotion)", () => {
    const style = { ...PACE, id: "sty-tie", code: "tie-tee", mrp: 2000, memberPrice: 1800 } as Style;
    const sku = `sku-tie-tee-ember-m`;
    const r = priceWebLines([{ skuId: sku, qty: 1 }], [style], [promo({ id: "tie", kind: "price-drop", pct: 10 })], { today: "2026-12-12", member: true });
    expect(r.lines[0]).toEqual({ skuId: sku, qty: 1, unitPrice: 1800 });
    expect(r.discount).toBe(0);
  });
  it("buy 2 get 1 counts across sizes and colours of the same style; the saving is one piece", () => {
    const r = priceWebLines([{ skuId: TEE("S"), qty: 1 }, { skuId: TEE("M", "bone"), qty: 1 }, { skuId: TEE("L"), qty: 1 }], STYLES, PROMOS, ctx);
    expect(r.lines.every((l) => l.promotionId === "promo-tees-b2g1")).toBe(true);
    expect(r.discount).toBe(PACE.mrp);
  });
  it("buy 2 get 1 does not mix styles: two tees and a hoodie get nothing", () => {
    const r = priceWebLines([{ skuId: TEE("M"), qty: 2 }, { skuId: HOODIE_M, qty: 1 }], STYLES, PROMOS, ctx);
    expect(r.discount).toBe(0);
    expect(r.lines.some((l) => l.promotionId)).toBe(false);
  });
  it("qty edits after applying: 2 -> nothing, 3 -> one free, 4 -> one free, 6 -> two free", () => {
    const off = (qty: number) => priceWebLines([{ skuId: TEE("M"), qty }], STYLES, PROMOS, ctx).discount;
    expect([off(2), off(3), off(4), off(6)]).toEqual([0, 2499, 2499, 4998]);
  });
  it("BxGy and a member birthday offer on the same line: the lower price wins either way", () => {
    const bday = { today: "2026-12-12", member: true, birthday: "12-25" };
    const three = priceWebLines([{ skuId: TEE("M"), qty: 3 }], STYLES, PROMOS, bday).lines[0];
    expect(three.promotionId).toBe("promo-tees-b2g1"); // 33% beats 15%
    const two = priceWebLines([{ skuId: TEE("M"), qty: 2 }], STYLES, PROMOS, bday).lines[0];
    expect(two).toMatchObject({ promotionId: "promo-birthday", listPrice: 2499, unitPrice: 2124.15 }); // 15% of MRP beats member 2299
    const big = [...PROMOS, promo({ id: "members-40", kind: "member", pct: 40 })];
    expect(priceWebLines([{ skuId: TEE("M"), qty: 3 }], STYLES, big, bday).lines[0].promotionId).toBe("members-40");
  });
  it("a guest never gets the member birthday offer, even with a birthday passed", () => {
    const r = priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, PROMOS, { today: "2026-12-12", member: false, birthday: "12-01" });
    expect(r.lines[0].promotionId).toBeUndefined();
  });
  it("birthday month boundary: 31 Dec counts for a December birthday, 1 Jan does not; a 01-01 birthday flips the other way", () => {
    const at = (today: string, birthday: string) => priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, PROMOS, { today, member: true, birthday }).lines[0].promotionId;
    expect(at("2026-12-31", "12-31")).toBe("promo-birthday");
    expect(at("2027-01-01", "12-31")).toBeUndefined();
    expect(at("2026-12-31", "01-01")).toBeUndefined();
    expect(at("2027-01-01", "01-01")).toBe("promo-birthday");
  });
  it("a valid code for other styles gives no discount on these lines", () => {
    const p = [promo({ id: "hood", kind: "code", code: "HOOD", pct: 30, styleCodes: ["shift-hoodie"] })];
    const r = priceWebLines([{ skuId: TEE("M"), qty: 1 }], STYLES, p, { ...ctx, code: "hood" });
    expect(r.discount).toBe(0);
    expect(r.lines[0]).toMatchObject({ skuId: TEE("M"), qty: 1, unitPrice: 2499 });
    expect(r.lines[0].promotionId).toBeUndefined();
  });
  it("total saved equals sum((list - unit) x qty) in whole paise on a mixed cart", () => {
    const r = priceWebLines(
      [{ skuId: TEE("S"), qty: 2 }, { skuId: TEE("L"), qty: 2 }, { skuId: HOODIE_M, qty: 1 }, { skuId: "sku-form-legging-navy-m", qty: 3 }],
      STYLES,
      PROMOS,
      { today: "2026-12-12", member: true, birthday: "12-02", code: "ENZI10" },
    );
    const saved = r.lines.reduce((s, l) => s + ((l.listPrice ?? l.unitPrice) - l.unitPrice) * l.qty, 0);
    expect(Math.round(saved * 100)).toBe(Math.round(r.discount * 100));
    expect(r.lines.every((l) => whole(l.unitPrice))).toBe(true);
    expect(whole(r.discount)).toBe(true);
  });
  it("a huge typed quantity does not throw", () => {
    expect(() => priceWebLines([{ skuId: TEE("M"), qty: 1e10 }], STYLES, PROMOS, ctx)).not.toThrow();
  });
});

// ---------- useCreateOrder ----------

const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
const ship = { name: "Demo Buyer", line: "12 Demo Road", city: "Pune", stateCode: "MH", pin: "411001" };
const input = (over: Partial<NewOrder> = {}): NewOrder => ({ phone: "9800099999", shipTo: ship, lines: [{ skuId: TEE("M"), qty: 1 }], method: "upi", points: 0, credit: 0, ...over });
const seeded = [...seed, ...shippedSeed].map((s) => s.id);
const added = async () => (await orderRepo.list({ pageSize: 100_000 })).items.filter((o) => !seeded.includes(o.id));
const counts = async () => [(await orderRepo.list({ pageSize: 1e6 })).total, (await ledgerRepo.list({ pageSize: 1e6 })).total, (await customerRepo.list({ pageSize: 1e6 })).total];
function hook(user = "usr-sujith") {
  localStorage.setItem(SESSION_KEY, user);
  return renderHook(() => useCreateOrder(), { wrapper }).result;
}
const create = async (i: NewOrder) => {
  const h = hook();
  let out!: Awaited<ReturnType<ReturnType<typeof useCreateOrder>>>;
  await act(async () => {
    out = await h.current(i);
  });
  return out;
};
const MEMBER = { joinedAt: "2026-01-01", via: "online" as const, otpVerifiedAt: "2026-01-01", tier: "member" as const, consent: { whatsapp: false, email: false }, preferredChannel: "whatsapp" as const };

describe("useCreateOrder with promotions", () => {
  it("stores the trimmed code as typed, net unit price, list price and promotion", async () => {
    const r = await create(input({ code: "  enzi10 " }));
    expect(r.ok).toBe(true);
    const [o] = await added();
    expect(o.promoCode).toBe("enzi10");
    expect(o.lines[0]).toMatchObject({ unitPrice: 2249.1, listPrice: 2499, promotionId: "promo-enzi10" });
    expect(o.payment.amount).toBe(2249.1);
  });
  it("a spaces-only code is no code: no promoCode, no listPrice, full price", async () => {
    expect((await create(input({ code: "   " }))).ok).toBe(true);
    const [o] = await added();
    expect(o.promoCode).toBeUndefined();
    expect(o.lines[0].listPrice).toBeUndefined();
    expect(o.lines[0].promotionId).toBeUndefined();
    expect(o.lines[0].unitPrice).toBe(2499);
  });
  it("an unknown code is refused with a sentence and nothing is written (no order, no stock, no new customer)", async () => {
    const before = await counts();
    const r = await create(input({ code: "NOPE" }));
    expect(r).toEqual({ ok: false, error: "We do not know the offer code NOPE." });
    expect(await counts()).toEqual(before);
  });
  it("expired yesterday: refused at 00:00 IST the day after the end, accepted at 23:59 IST on the end day", async () => {
    clock("2027-03-31T18:29:00Z"); // 23:59 IST 31 Mar
    expect((await create(input({ code: "ENZI10" }))).ok).toBe(true);
    clock("2027-03-31T18:30:00Z"); // 00:00 IST 1 Apr
    const before = await counts();
    expect(await create(input({ code: "ENZI10" }))).toEqual({ ok: false, error: "The offer code ENZI10 ended on 2027-03-31." });
    expect(await counts()).toEqual(before);
  });
  it("starts tomorrow: refused at 23:30 IST the day before, accepted at 00:30 IST on the start day", async () => {
    await promotionRepo.createWithId("promo-tomorrow", { ...promo({ id: "promo-tomorrow", kind: "code", code: "NEWDAY", pct: 20, startsOn: "2026-12-13", endsOn: "2026-12-31" }) } as never);
    clock("2026-12-12T18:00:00Z"); // 23:30 IST 12 Dec
    expect(await create(input({ code: "newday" }))).toEqual({ ok: false, error: "The offer code newday starts on 2026-12-13." });
    expect(await added()).toHaveLength(0);
    clock("2026-12-12T19:00:00Z"); // 00:30 IST 13 Dec
    expect((await create(input({ code: "newday" }))).ok).toBe(true);
    expect((await added())[0].lines[0]).toMatchObject({ promotionId: "promo-tomorrow", unitPrice: 1999.2 });
  });
  it("records: a valid code for other styles is accepted with no discount, and the code is still stored", async () => {
    await promotionRepo.createWithId("promo-hood", { ...promo({ id: "promo-hood", kind: "code", code: "HOOD", pct: 30, styleCodes: ["shift-hoodie"] }) } as never);
    const r = await create(input({ code: "HOOD" }));
    expect(r.ok).toBe(true);
    const [o] = await added();
    expect(o.lines[0].unitPrice).toBe(2499);
    expect(o.lines[0].promotionId).toBeUndefined();
    expect(o.promoCode).toBe("HOOD");
  });
  it("BxGy across sizes: each size stores its own net price; saved = sum((list - unit) x qty) in whole paise and the paid amount is the net total", async () => {
    const r = await create(input({ code: "ENZI10", lines: [{ skuId: TEE("S"), qty: 1 }, { skuId: TEE("M"), qty: 1 }, { skuId: TEE("L"), qty: 1 }] }));
    expect(r.ok).toBe(true);
    const [o] = await added();
    expect(o.lines.every((l) => l.promotionId === "promo-tees-b2g1" && l.listPrice === 2499)).toBe(true);
    const saved = o.lines.reduce((s, l) => s + ((l.listPrice ?? l.unitPrice) - l.unitPrice) * l.qty, 0);
    expect(Math.round(saved * 100)).toBe(249900);
    const net = o.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    expect(Math.round(net * 100)).toBe(Math.round(o.payment.amount * 100));
    expect(o.lines.every((l) => whole(l.unitPrice))).toBe(true);
  });
  it("a member in the birthday month: 15% off MRP beats the member price; listPrice is the MRP", async () => {
    await customerRepo.update("cus-007", { member: { ...MEMBER, birthday: "12-31" } } as never);
    expect((await create(input({ phone: "9800010007" }))).ok).toBe(true);
    expect((await added())[0].lines[0]).toMatchObject({ listPrice: 2499, unitPrice: 2124.15, promotionId: "promo-birthday" });
  });
  it("a member outside the birthday month pays the member price and stores no listPrice/promotionId", async () => {
    await customerRepo.update("cus-007", { member: { ...MEMBER, birthday: "06-15" } } as never);
    expect((await create(input({ phone: "9800010007" }))).ok).toBe(true);
    const l = (await added())[0].lines[0];
    expect(l.unitPrice).toBe(2299);
    expect(l.listPrice).toBeUndefined();
    expect(l.promotionId).toBeUndefined();
  });
  it("a member with ENZI10: the code is worked out on the MRP and does not stack on the member price", async () => {
    await customerRepo.update("cus-007", { member: MEMBER } as never);
    expect((await create(input({ phone: "9800010007", code: "ENZI10" }))).ok).toBe(true);
    expect((await added())[0].lines[0]).toMatchObject({ listPrice: 2499, unitPrice: 2249.1, promotionId: "promo-enzi10" }); // not 2069.1
  });
  it("a guest pays MRP with no member offer", async () => {
    expect((await create(input({ phone: "9800010029" }))).ok).toBe(true);
    const [o] = await added();
    expect(o.lines[0]).toMatchObject({ unitPrice: 2499 });
    expect(o.lines[0].promotionId).toBeUndefined();
  });
  it("a guest who becomes a member before submit is priced as a member at submit", async () => {
    await customerRepo.update("cus-029", { member: { ...MEMBER, birthday: "12-01" } } as never);
    expect((await create(input({ phone: "9800010029" }))).ok).toBe(true);
    expect((await added())[0].lines[0]).toMatchObject({ listPrice: 2499, unitPrice: 2124.15, promotionId: "promo-birthday" });
  });
  it("store credit above the net total (but below the list total) is refused and nothing is written", async () => {
    await customerRepo.update("cus-007", { member: MEMBER } as never);
    const before = await counts();
    const r = await create(input({ phone: "9800010007", lines: [{ skuId: TEE("M"), qty: 3 }], credit: 5000 }));
    expect(r).toEqual({ ok: false, error: "Points and store credit cannot be more than the order total." });
    expect(await counts()).toEqual(before);
  });
});

// ---------- the form ----------

const pick = async (label: string, option: RegExp | string) => {
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = async (label: string, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } });
async function fill(qty: string, code = "") {
  await type("Customer mobile number", "9800099999");
  await type("Ship to: name", "Demo Buyer");
  await type("Address line", "12 Demo Road");
  await type("City", "Pune");
  await pick("State", "MH");
  await type("PIN code", "411001");
  await pick("Style", "Pace Tee");
  await pick("Colour", "Ember");
  await pick("Size", "M");
  await type("Quantity", qty);
  if (code) await type("Offer code", code);
}
const button = () => screen.getByRole("button", { name: "Payment succeeded (demo)" });

describe("OrderForm with promotions", () => {
  it("a double submit makes one order", async () => {
    renderAs(<OrderForm />);
    await fill("3");
    fireEvent.click(button());
    fireEvent.click(button());
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(await added()).toHaveLength(1);
  });
  it("shows the was-price, offer and saving, and never 'undefined' or 'NaN', while qty is edited", async () => {
    const { container } = renderAs(<OrderForm />);
    await fill("3");
    expect(await screen.findByText(/\(was .*Buy 2 get 1 free/)).toBeInTheDocument();
    expect(screen.getByText(/you save/)).toBeInTheDocument();
    for (const q of ["", "0", "-1", "1.5", "abc", "2"]) {
      await type("Quantity", q);
      expect(container.textContent).not.toMatch(/undefined|NaN/);
    }
    expect(screen.queryByText(/you save/)).not.toBeInTheDocument(); // 2 tees: no BxGy
  });
  it("shows the code problem under the field; blank code shows none", async () => {
    renderAs(<OrderForm />);
    await fill("1", "ZZZ");
    expect(await screen.findByText("We do not know the offer code ZZZ.")).toBeInTheDocument();
    await type("Offer code", "");
    await waitFor(() => expect(screen.queryByText(/offer code ZZZ/)).not.toBeInTheDocument());
  });
  it("a huge quantity does not crash the form", async () => {
    renderAs(<OrderForm />);
    await fill("1");
    await type("Quantity", "99999999999");
    expect(screen.getByLabelText("Quantity")).toBeInTheDocument();
  });
  it("support may take an order; auditor and warehouse may not", async () => {
    const a = renderAs(<OrderForm />, "usr-neha");
    expect(await screen.findByLabelText("Offer code")).toBeInTheDocument();
    a.unmount();
    for (const u of ["usr-anil", "usr-rajesh"]) {
      const v = renderAs(<OrderForm />, u);
      expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
      expect(screen.queryByLabelText("Offer code")).not.toBeInTheDocument();
      v.unmount();
    }
  });
});

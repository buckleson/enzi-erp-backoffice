// S-G.14 edges: UPI at the till — tender dialog QR block, stored ref, receipt, close dialog, old stored sessions, returns, reports.
import { skusOf, type Style } from "@enzi/domain/product/style";
import type { Customer } from "@enzi/domain/sales/customer";
import { TENDER_METHODS } from "@enzi/domain/sales/till";
import { onHand } from "@enzi/domain/stock/ledger";
import { fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import seedSessions from "@/src/data/seed/selling/till-sessions.json";
import seedStyles from "@/src/data/seed/stock/styles.json";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { sellingItems } from "@/src/modules/attention/selling-items";
import { openDifferences, tillRows } from "../reports/aggregate";
import { ALL, hasDifference, METHOD_LABEL, saleRepo, sessionRepo, useCloseSession, useReviewSession, useSell, type SaleRow, type SessionRow } from "./data";
import { CloseDialog } from "./close-dialog";
import { returnOrderOf, useCounterReturn } from "./returns";
import { SaleView } from "./sale-view";
import { SessionView } from "./session-view";
import { TillPage } from "./till-page";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const FOUNDER = "usr-sujith";
const PRIYA = "usr-priya"; // store, Bandra
const FARAH = "usr-farah"; // finance
const BANDRA = "loc-store-bandra";
const BANDRA_OPEN = "ses-seed-14"; // float 2000, no sales
const QR = "Scan to pay (demo)";
const MEMBER: Customer = { id: "cus-001", phone: "+919800010001", addresses: [], member: { joinedAt: "2026-01-06", via: "online", otpVerifiedAt: "2026-01-06", tier: "founding", consent: { whatsapp: true, email: true }, preferredChannel: "email" } };
const styles = seedStyles as never as Style[];
const allSkus = styles.flatMap((s) => skusOf(s).map((k) => ({ ...k, style: s })));
const r2 = (n: number) => Math.round(n * 100) / 100;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

beforeEach(() => {
  localStorage.clear();
  push.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 11, 12) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function stocked(min = 2, member = false) {
  const moves = (await ledgerRepo.list({ pageSize: 100_000 })).items;
  const hit = allSkus.find((k) => onHand(moves, { skuId: k.id, locationId: BANDRA, state: "ready", ownerId: "co-in" }) >= min && (member ? k.style.memberPrice !== undefined : k.style.memberPrice === undefined));
  if (!hit) throw new Error("no stocked SKU at Bandra");
  return hit;
}
const hooks = (userId: string) => {
  localStorage.setItem(SESSION_KEY, userId);
  return renderHook(() => ({ sell: useSell(), close: useCloseSession(), review: useReviewSession(), ret: useCounterReturn() }), { wrapper: AppProviders }).result.current;
};
const sold = async (tenders: (total: number) => { method: "cash" | "card" | "upi" | "store-credit" | "points"; amount: number }[], qty = 1, customer?: Customer) => {
  const sku = await stocked(qty + 1, !!customer);
  const price = customer ? sku.style.memberPrice! : sku.style.mrp;
  const h = hooks(PRIYA);
  const res = await h.sell({ storeId: BANDRA, lines: [{ skuId: sku.id, qty }], tenders: tenders(r2(price * qty)), ...(customer ? { customer } : {}) });
  if (!res.ok) throw new Error(res.error);
  return { sku, total: r2(price * qty), sale: res.sale, h };
};

describe("labels", () => {
  it("METHOD_LABEL names UPI and covers every tender method", () => {
    expect(METHOD_LABEL.upi).toBe("UPI");
    expect(Object.keys(METHOD_LABEL).sort()).toEqual([...TENDER_METHODS].sort());
  });
});

describe("tender dialog: UPI", () => {
  async function ready() {
    const sku = await stocked();
    renderAs(<TillPage />, PRIYA);
    fireEvent.change(await screen.findByLabelText("SKU code"), { target: { value: sku.code } });
    fireEvent.click(screen.getByRole("button", { name: "Add item" }));
    await screen.findByText(new RegExp(`${sku.size} × 1`));
    fireEvent.click(screen.getByRole("button", { name: "Take payment" }));
    return { sku, dialog: await screen.findByRole("dialog") };
  }
  const field = (d: HTMLElement, name: string, value: string) => fireEvent.change(within(d).getByLabelText(name), { target: { value } });
  const complete = (d: HTMLElement) => within(d).getByRole("button", { name: "Complete sale" });

  it("has a UPI field with the demo hint; no QR block while empty", async () => {
    const { dialog } = await ready();
    expect(within(dialog).getByLabelText("UPI (₹)")).toHaveValue("");
    expect(within(dialog).getByText("Demo: no UPI gateway is connected.")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(QR)).not.toBeInTheDocument();
  });

  it.each([["0"], ["0.00"], ["-5"], ["abc"], ["   "]])("a UPI entry of %j shows no QR block", async (v) => {
    const { dialog } = await ready();
    field(dialog, "UPI (₹)", v);
    expect(within(dialog).queryByLabelText(QR)).not.toBeInTheDocument();
  });

  it("0.01 shows the QR block with the amount; clearing it hides it again", async () => {
    const { dialog } = await ready();
    field(dialog, "UPI (₹)", "0.01");
    expect(within(dialog).getByLabelText(QR)).toHaveTextContent("₹0.01");
    field(dialog, "UPI (₹)", "");
    expect(within(dialog).queryByLabelText(QR)).not.toBeInTheDocument();
  });

  it("UPI exactly the total completes; the stored tender carries DEMO-UPI-<number>", async () => {
    const { sku, dialog } = await ready();
    field(dialog, "UPI (₹)", String(sku.style.mrp));
    expect(within(dialog).getByRole("status")).toHaveTextContent("Paid in full");
    expect(within(dialog).getByLabelText(QR)).toHaveTextContent(rupees(sku.style.mrp));
    fireEvent.click(complete(dialog));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const sale = (await saleRepo.list(ALL)).items.find((s) => s.tenders.some((t) => t.method === "upi"))!;
    expect(sale.tenders).toEqual([{ method: "upi", amount: sku.style.mrp, ref: `DEMO-UPI-${sale.number}` }]);
    expect(sale.changeGiven).toBe(0);
  });

  it("UPI over the total is refused with the reason and nothing is sold", async () => {
    const { sku, dialog } = await ready();
    const before = (await saleRepo.list(ALL)).total;
    field(dialog, "UPI (₹)", String(sku.style.mrp + 0.01));
    fireEvent.click(complete(dialog));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Only cash can be over the total");
    expect((await saleRepo.list(ALL)).total).toBe(before);
    expect(push).not.toHaveBeenCalled();
  });

  it("cash + UPI: the change comes from the cash", async () => {
    const { sku, dialog } = await ready();
    field(dialog, "UPI (₹)", String(sku.style.mrp - 100));
    field(dialog, "Cash received (₹)", "500");
    expect(within(dialog).getByRole("status")).toHaveTextContent("Change to give ₹400.00");
    fireEvent.click(complete(dialog));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const sale = (await saleRepo.list(ALL)).items.find((s) => s.changeGiven === 400)!;
    expect(sale.tenders).toEqual([{ method: "cash", amount: 500 }, { method: "upi", amount: sku.style.mrp - 100, ref: `DEMO-UPI-${sale.number}` }]);
  });

  it.each([["-1"], ["abc"]])("a UPI entry of %j disables Complete sale", async (bad) => {
    const { sku, dialog } = await ready();
    field(dialog, "Card (₹)", String(sku.style.mrp));
    field(dialog, "UPI (₹)", bad);
    expect(complete(dialog)).toBeDisabled();
  });
});

describe("refs and receipt", () => {
  it("two UPI sales get distinct refs that follow their numbers", async () => {
    const a = await sold((t) => [{ method: "upi", amount: t }]);
    const b = await sold((t) => [{ method: "upi", amount: t }]);
    const refs = [a.sale, b.sale].map((s) => s.tenders.find((t) => t.method === "upi")!.ref);
    expect(refs).toEqual([`DEMO-UPI-${a.sale.number}`, `DEMO-UPI-${b.sale.number}`]);
    expect(refs[0]).not.toBe(refs[1]);
  });

  it("the receipt shows UPI with its ref (demo), next to card's Approved (demo)", async () => {
    const { sale, total } = await sold((t) => [{ method: "card", amount: 100 }, { method: "upi", amount: r2(t - 100) }]);
    renderAs(<SaleView id={sale.id} />, PRIYA);
    expect(await screen.findByText(`UPI: ${rupees(r2(total - 100))} · Ref DEMO-UPI-${sale.number} (demo)`)).toBeInTheDocument();
    expect(screen.getByText(/Card: .* · Approved \(demo\)/)).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it("a stored UPI tender without a ref shows the amount and no Ref", async () => {
    const { sale } = await sold((t) => [{ method: "upi", amount: t }]);
    await saleRepo.update(sale.id, { tenders: sale.tenders.map(({ method, amount }) => ({ method, amount })) });
    renderAs(<SaleView id={sale.id} />, PRIYA);
    expect(await screen.findByText(`UPI: ${rupees(sale.tenders[0].amount)}`)).toBeInTheDocument();
    expect(screen.queryByText(/Ref /)).not.toBeInTheDocument();
  });

  it("a member paying by UPI earns points like card", async () => {
    const { sale } = await sold((t) => [{ method: "upi", amount: t }], 1, MEMBER);
    renderAs(<SaleView id={sale.id} />, PRIYA);
    expect(await screen.findByText(/^Points earned: [1-9]\d*$/)).toBeInTheDocument();
  });
});

describe("close dialog with UPI sales", () => {
  it("UPI shows its expected amount and no count field; closing fills counted.upi from expected, no reason", async () => {
    const { sale } = await sold((t) => [{ method: "upi", amount: t }]);
    const upiAmount = sale.tenders[0].amount;
    const onOpenChange = vi.fn();
    renderAs(<CloseDialog session={(await sessionRepo.get(BANDRA_OPEN))!} onOpenChange={onOpenChange} />, PRIYA);
    const dialog = await screen.findByRole("dialog");
    const row = (await within(dialog).findByText("UPI")).closest("tr")!;
    await waitFor(() => expect(row).toHaveTextContent(rupees(upiAmount)));
    expect(within(dialog).queryByLabelText("Counted upi")).not.toBeInTheDocument();
    expect(within(row).queryByRole("textbox")).not.toBeInTheDocument();
    for (const [m, v] of [["cash", "2000"], ["card", "0"], ["store credit", "0"], ["points", "0"]]) fireEvent.change(within(dialog).getByLabelText(`Counted ${m}`), { target: { value: v } });
    expect(within(dialog).queryByLabelText("Reason for the difference")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close and send to head office" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    const s = (await sessionRepo.get(BANDRA_OPEN))!;
    expect(s).toMatchObject({ status: "closed", counted: { cash: 2000, upi: upiAmount }, expected: { cash: 2000, upi: upiAmount } });
    expect(s.differenceReason).toBeUndefined();
    expect(hasDifference(s)).toBe(false);
  });

  it("short cash with UPI sales: the reason is about cash only and UPI stays matched", async () => {
    const { sale } = await sold((t) => [{ method: "upi", amount: t }]);
    const { close } = hooks(PRIYA);
    const res = await close(BANDRA_OPEN, { cash: 1800, card: 0, upi: sale.tenders[0].amount, "store-credit": 0, points: 0 }, "short 200");
    if (!res.ok) throw new Error(res.error);
    const items = sellingItems({ pos: [], rfqs: [], samples: [], requisitions: [], contractItems: [], users: [{ id: "u-fin", name: "F", role: "finance" }], supplierName: () => "s", materialName: () => "m", sessions: [res.session] } as never, "2026-12-11");
    expect(items.filter((i) => i.kind === "till-difference").map((i) => i.title)).toEqual([expect.stringContaining("₹200 short")]);
  });

  it("a session view with UPI sales shows the UPI row without NaN", async () => {
    await sold((t) => [{ method: "upi", amount: t }]);
    renderAs(<SessionView id={BANDRA_OPEN} />, PRIYA);
    expect(await screen.findByText("UPI")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN/);
  });
});

describe("old stored sessions without upi", () => {
  /** What a browser stored before UPI: every amounts object has only four keys. */
  const legacy = () =>
    (seedSessions as Record<string, unknown>[]).map((s) => {
      const strip = (a: unknown) => {
        if (!a) return a;
        const { upi: _u, ...rest } = a as Record<string, number>;
        return rest;
      };
      const row: Record<string, unknown> = { ...s, createdAt: "t", updatedAt: "t" };
      if (s.counted) row.counted = strip(s.counted);
      if (s.expected) row.expected = strip(s.expected);
      if (s.id === "ses-seed-05") row.reviewNote = "legacy marker";
      return row;
    });
  beforeEach(() => {
    const rows = legacy();
    expect(rows.every((r) => !r.counted || !("upi" in (r.counted as object)))).toBe(true);
    localStorage.setItem("enzi:v1:till-sessions", JSON.stringify(rows));
  });

  it("load as stored (not re-seeded), with upi 0 on both sides", async () => {
    const items = (await sessionRepo.list(ALL)).items;
    expect(items.find((s) => s.id === "ses-seed-05")?.reviewNote).toBe("legacy marker");
    for (const s of items.filter((x) => x.counted)) {
      expect(s.counted!.upi, s.id).toBe(0);
      expect(s.expected!.upi, s.id).toBe(0);
    }
  });

  it("differences, attention and reports read them without NaN; only Khan Market's ₹200 short shows", async () => {
    const items = (await sessionRepo.list(ALL)).items;
    expect(items.filter(hasDifference).map((s) => s.id)).toEqual(["ses-seed-13"]);
    expect(openDifferences(items).map((s) => s.id)).toEqual(["ses-seed-13"]);
    const rows = tillRows(items, "", "");
    for (const r of rows) for (const v of [r.expected, r.counted, r.difference]) expect(Number.isNaN(v), r.sessionId).toBe(false);
    const attention = sellingItems({ pos: [], rfqs: [], samples: [], requisitions: [], contractItems: [], users: [{ id: "u-fin", name: "F", role: "finance" }], supplierName: () => "s", materialName: () => "m", sessions: items } as never, "2026-12-11");
    expect(attention.filter((i) => i.kind === "till-difference").map((i) => i.title)).toEqual([expect.stringContaining("₹200 short")]);
  });

  it("a reviewed one views without NaN and with a UPI row", async () => {
    renderAs(<SessionView id="ses-seed-05" />, FOUNDER);
    expect(await screen.findByText("UPI")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN/);
  });

  it("the open one closes (upi stored as 0) and then reviews", async () => {
    const { close } = hooks(PRIYA);
    const c = await close(BANDRA_OPEN, { cash: 2000, card: 0, upi: 0, "store-credit": 0, points: 0 });
    if (!c.ok) throw new Error(c.error);
    expect(c.session.counted?.upi).toBe(0);
    const { review } = hooks(FARAH);
    const r = await review(BANDRA_OPEN, "matched");
    if (!r.ok) throw new Error(r.error);
    expect((await sessionRepo.get(BANDRA_OPEN))).toMatchObject({ status: "reviewed", counted: { upi: 0 }, expected: { upi: 0 } });
  });

  it("the close dialog on an old open session closes without asking for a UPI count", async () => {
    const onOpenChange = vi.fn();
    renderAs(<CloseDialog session={(await sessionRepo.get(BANDRA_OPEN))!} onOpenChange={onOpenChange} />, PRIYA);
    const dialog = await screen.findByRole("dialog");
    for (const [m, v] of [["cash", "2000"], ["card", "0"], ["store credit", "0"], ["points", "0"]]) fireEvent.change(await within(dialog).findByLabelText(`Counted ${m}`), { target: { value: v } });
    expect(dialog.textContent).not.toMatch(/NaN/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close and send to head office" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect((await sessionRepo.get(BANDRA_OPEN))?.counted?.upi).toBe(0);
  });
});

describe("returns of UPI sales", () => {
  const base = { id: "sale-u", number: "BD-R-0099", storeId: BANDRA, sessionId: "ses-x", at: "2026-12-10T10:00:00.000Z", lines: [{ skuId: "a", qty: 2, unitPrice: 1000 }], createdAt: "x", updatedAt: "x" };

  it("returnOrderOf: UPI only is the refund base", () => {
    const o = returnOrderOf({ ...base, tenders: [{ method: "upi", amount: 2000, ref: "DEMO-UPI-BD-R-0099" }], changeGiven: 0 } as SaleRow, "c", []);
    expect(o.payment).toMatchObject({ amount: 2000, storeCredit: 0, points: 0 });
  });

  it("returnOrderOf: cash + card + UPI net of change, to the paisa; credit and points as tendered", () => {
    const sale = { ...base, tenders: [{ method: "cash", amount: 500.5 }, { method: "card", amount: 300.25 }, { method: "upi", amount: 1099.56 }, { method: "store-credit", amount: 100 }, { method: "points", amount: 50 }], changeGiven: 50.31 } as SaleRow;
    expect(returnOrderOf(sale, "c", []).payment).toMatchObject({ amount: 1850, storeCredit: 100, points: 50 });
  });

  it("a till return of a UPI-only sale refunds the full UPI amount as credit", async () => {
    const { sku, total, sale, h } = await sold((t) => [{ method: "upi", amount: t }], 2, MEMBER);
    const res = await h.ret({ saleId: sale.id, lines: [{ skuId: sku.id, reason: "defect", ready: 2, rework: 0, rejected: 0 }] });
    if (!res.ok) throw new Error(res.error);
    expect(res.amount).toBe(total);
  });

  it("a split cash + UPI sale with change, one of two pieces returned: half of what was kept", async () => {
    const { sku, total, sale, h } = await sold((t) => [{ method: "cash", amount: 600 }, { method: "upi", amount: r2(t - 500) }], 2, MEMBER);
    expect(sale.changeGiven).toBe(100);
    const res = await h.ret({ saleId: sale.id, lines: [{ skuId: sku.id, reason: "defect", ready: 1, rework: 0, rejected: 0 }] });
    if (!res.ok) throw new Error(res.error);
    expect(res.amount).toBe(r2(total / 2));
  });

  it("a till return does not change the session's expected UPI (refunds are credit, not UPI)", async () => {
    const { sku, total, sale, h } = await sold((t) => [{ method: "upi", amount: t }], 2, MEMBER);
    const ok = await h.ret({ saleId: sale.id, lines: [{ skuId: sku.id, reason: "defect", ready: 1, rework: 0, rejected: 0 }] });
    expect(ok.ok).toBe(true);
    const c = await h.close(BANDRA_OPEN, { cash: 2000, card: 0, upi: total, "store-credit": 0, points: 0 });
    if (!c.ok) throw new Error(c.error);
    expect(c.session.expected?.upi).toBe(total);
    expect(c.session.differenceReason).toBeUndefined();
  });
});

describe("reports and seed", () => {
  it("tillRows totals include UPI; a UPI-only difference is an open difference", () => {
    const a = (upi: number) => ({ cash: 100, card: 0, upi, "store-credit": 0, points: 0 });
    const ses = (id: string, expected: ReturnType<typeof a>, counted: ReturnType<typeof a>) => ({ id, storeId: BANDRA, openedAt: "2026-12-10T04:30:00.000Z", status: "closed", expected, counted });
    const list = [ses("same", a(250), a(250)), ses("upi-off", a(250), a(249.99))];
    expect(tillRows(list, "", "").map((r) => [r.sessionId, r.expected, r.counted, r.difference])).toEqual([
      ["same", 350, 350, 0],
      ["upi-off", 350, 349.99, -0.01],
    ]);
    expect(openDifferences(list).map((s) => s.id)).toEqual(["upi-off"]);
  });

  it("every seeded closed or reviewed session carries upi 0 on both sides, keys as TENDER_METHODS", () => {
    for (const s of (seedSessions as SessionRow[]).filter((x) => x.status !== "open")) {
      expect(Object.keys(s.counted!).sort(), s.id).toEqual([...TENDER_METHODS].sort());
      expect(Object.keys(s.expected!).sort(), s.id).toEqual([...TENDER_METHODS].sort());
      expect([s.counted!.upi, s.expected!.upi], s.id).toEqual([0, 0]);
    }
  });
});

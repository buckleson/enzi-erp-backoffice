// S6.16 edges: Payables screen (due, ageing, open credits, GRNI), the invoice adapter, GRNI rows and access. Run with TZ=Asia/Kolkata.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";

import PayablesRoute from "@/app/(console)/money/payables/page";
import invoices from "@/src/data/seed/buying/invoices.json";
import pos from "@/src/data/seed/buying/purchase-orders.json";
import fx from "@/src/data/seed/fx.json";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { AreaGuard } from "@/src/shell/area-guard";

import { localToday } from "@enzi/domain/dates";
import { convertUnits, formatMinor, rateOn, toMinor, type RateRow } from "@enzi/domain/finance/money";
import { AGEING_BUCKETS, apAgeing, paymentsDue } from "@enzi/domain/finance/payables";
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import type { SupplierInvoice } from "@enzi/domain/procurement/supplier-invoice";

import { invoiceRepo } from "../../buying/invoices/data";
import { returnRepo } from "../../buying/returns/data";
import { runRepo, toPayableInvoice } from "../payment-runs/data";
import { grniRows } from "./grni";
import { Payables } from "./page";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/money/payables"),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
  notFound: vi.fn(),
}));

const TODAY = "2026-12-14";
const poOf = (id: string) => pos.find((p) => p.id === id) as unknown as PurchaseOrder;
const invoiceOf = (id: string) => invoices.find((i) => i.id === id) as unknown as SupplierInvoice;
const payable = (id: string) => toPayableInvoice(invoiceOf(id), poOf(invoiceOf(id).poId));
const allPayables = () => invoices.map((i) => payable(i.id));
const rates = fx as RateRow[];

/** A local wall-clock instant; with TZ=Asia/Kolkata, 01:00 local is 19:30 UTC the day before. */
const clock = (iso: string) => vi.setSystemTime(new Date(iso));
const as = (user: string, ui: React.ReactElement = <Payables />) => {
  localStorage.setItem(SESSION_KEY, user);
  return render(ui, { wrapper: AppProviders });
};
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const bodyRows = (table: HTMLElement) => within(table).getAllByRole("row").filter((r) => r.querySelector("td"));
const cells = (row: HTMLElement) => [...row.querySelectorAll("td")].map((c) => c.textContent?.trim() ?? "");
const dueTable = async () => screen.findByRole("table", { name: "Payments due" });
const dueNumbers = async () => {
  const t = await dueTable();
  await within(t).findByText("INV-000004");
  return bodyRows(t).map((r) => cells(r)[1]);
};

type RunInput = Parameters<typeof runRepo.create>[0];
const run = (status: RunInput["status"], invoiceIds: string[], creditNoteIds: string[] = []): RunInput => ({
  number: "PMT-SG-0099",
  companyId: "co-sg",
  currency: "INR",
  payDate: "2026-12-20",
  status,
  items: [{ supplierId: "sup-packcraft", invoiceIds, creditNoteIds, amountMinor: 1, reference: "PMT-SG-0099-1" }],
  madeBy: { id: "usr-farah", name: "Farah Khan" },
  history: [],
});

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2026-12-14T10:00:00+05:30");
  vi.mocked(usePathname).mockReturnValue("/money/payables");
});
afterEach(() => vi.useRealTimers());

describe("invoice adapter (qty x rate + tax at the PO line's taxPct, in paise)", () => {
  it("real seed invoices: INR at 18% and 5%, USD at 5%", () => {
    expect(payable("inv-000004")).toMatchObject({ currency: "INR", totalMinor: 2_378_880, dueDate: "2026-12-31", supplierId: "sup-packcraft" }); // 4800 x 4.20 = 20160 + 18%
    expect(payable("inv-000005")).toMatchObject({ currency: "INR", totalMinor: 48_510_000 }); // 1500 x 308 = 462000 + 5%
    expect(payable("inv-000011")).toMatchObject({ currency: "USD", totalMinor: 321_300, status: "on-hold" }); // 600 x 5.10 + 5%
  });

  it("net and tax are each rounded to paise: 7 x 1.13 = 7.91, 12% = 0.9492 -> 0.95, total 886", () => {
    const base = invoiceOf("inv-000004");
    const po = { currency: "INR", lines: [{ ...poOf("po-in-000203").lines[0], id: "x-l1", taxPct: 12 }] };
    const inv = { ...base, lines: [{ ...base.lines[0], poLineId: "x-l1", qty: 7, rate: 1.13 }] } as SupplierInvoice;
    expect(toPayableInvoice(inv, po).totalMinor).toBe(886);
  });

  it("a line whose PO line is gone carries no tax; an invoice with no lines totals 0", () => {
    const base = invoiceOf("inv-000004");
    const po = poOf("po-in-000203");
    expect(toPayableInvoice({ ...base, lines: [{ ...base.lines[0], poLineId: "nope" }] } as SupplierInvoice, po).totalMinor).toBe(2_016_000);
    expect(toPayableInvoice({ ...base, lines: [] } as SupplierInvoice, po).totalMinor).toBe(0);
  });
});

describe("payments due (AC 1, AC 3)", () => {
  it("on seed only INV-000004 and INV-000005 are due; paid-run invoices and non-approved ones are not", async () => {
    as("usr-farah");
    expect(await dueNumbers()).toEqual(["INV-000004", "INV-000005"]);
    for (const n of ["INV-000002", "INV-000003", "INV-000009", "INV-000010", "INV-000011", "INV-000012"]) {
      expect(screen.queryByText(n)).not.toBeInTheDocument();
    }
  });

  it("a row shows supplier, invoice, due date, amount in its currency", async () => {
    as("usr-farah");
    const t = await dueTable();
    const row = (await within(t).findByText("INV-000004")).closest("tr")!;
    const c = cells(row);
    expect(c[0]).toBe("PackCraft Bhiwandi");
    expect(c[3]).toBe("23788.80 INR");
    expect(c[2]).not.toBe("");
  });

  it("a newly approved invoice shows up as due", async () => {
    await invoiceRepo.update("inv-000006", { status: "approved" });
    as("usr-farah");
    expect(await dueNumbers()).toEqual(["INV-000006", "INV-000004", "INV-000005"]);
    const row = screen.getByText("INV-000006").closest("tr")!;
    expect(cells(row)[3]).toBe("14784.00 INR"); // 12000 x 1.10 + 12%
  });

  it.each(["draft", "approved", "file-generated", "paid"] as const)("an invoice held by a %s run is not due", async (status) => {
    await runRepo.create(run(status, ["inv-000004"]));
    as("usr-farah");
    const t = await dueTable();
    await within(t).findByText("INV-000005");
    expect(within(t).queryByText("INV-000004")).not.toBeInTheDocument();
  });

  it("a cancelled run frees its invoice", async () => {
    await runRepo.create(run("cancelled", ["inv-000004"]));
    as("usr-farah");
    expect(await dueNumbers()).toEqual(["INV-000004", "INV-000005"]);
  });

  it("domain: due list on the seed excludes all paid-run invoices", async () => {
    const seededRuns = (await runRepo.list({ pageSize: 100 })).items;
    expect(paymentsDue(allPayables(), seededRuns, TODAY).map((i) => i.id)).toEqual(["inv-000004", "inv-000005"]);
  });
});

describe("overdue flag with a fake clock (TZ=Asia/Kolkata)", () => {
  it("due today (2026-12-31 local, still 12-30 in UTC) is not overdue", async () => {
    clock("2026-12-31T01:00:00+05:30");
    expect(localToday()).toBe("2026-12-31");
    as("usr-farah");
    const t = await dueTable();
    const row = (await within(t).findByText("INV-000004")).closest("tr")!;
    expect(within(row).queryByText("Overdue")).not.toBeInTheDocument();
  });

  it("due yesterday is overdue, even when UTC still says the due day; a later due date is not", async () => {
    clock("2027-01-01T01:00:00+05:30");
    expect(localToday()).toBe("2027-01-01");
    as("usr-farah");
    const t = await dueTable();
    const late = (await within(t).findByText("INV-000004")).closest("tr")!;
    expect(within(late).getByText("Overdue")).toBeInTheDocument();
    const notLate = within(t).getByText("INV-000005").closest("tr")!;
    expect(within(notLate).queryByText("Overdue")).not.toBeInTheDocument();
    expect(within(t).getAllByText("Overdue")).toHaveLength(1);
  });
});

describe("currency filter", () => {
  it("seed has only INR due: All currencies + INR chips", async () => {
    as("usr-farah");
    await dueNumbers();
    const chips = within(screen.getByRole("radiogroup", { name: "Currency" })).getAllByRole("radio").map((r) => r.textContent);
    expect(chips).toEqual(["All currencies", "INR"]);
  });

  it("with a USD invoice approved, USD shows only it, INR only the INR ones, All shows every one", async () => {
    await invoiceRepo.update("inv-000011", { status: "approved" });
    as("usr-farah");
    const t = await dueTable();
    await within(t).findByText("INV-000011");
    expect(bodyRows(t)).toHaveLength(3);
    fireEvent.click(screen.getByRole("radio", { name: "USD" }));
    expect(bodyRows(t).map((r) => cells(r)[1])).toEqual(["INV-000011"]);
    expect(cells(bodyRows(t)[0])[3]).toBe("3213.00 USD");
    fireEvent.click(screen.getByRole("radio", { name: "INR" }));
    expect(bodyRows(t).map((r) => cells(r)[1]).sort()).toEqual(["INV-000004", "INV-000005"]);
    fireEvent.click(screen.getByRole("radio", { name: "All currencies" }));
    expect(bodyRows(t)).toHaveLength(3);
  });
});

describe("AP ageing (per currency, per supplier, totals)", () => {
  const sumCheck = (asOf: string) => {
    for (const c of apAgeing(allPayables(), [], asOf)) {
      for (const s of c.suppliers) expect(AGEING_BUCKETS.reduce((n, k) => n + s[k], 0), `${c.currency} ${s.supplierId}`).toBe(s.total);
      for (const k of [...AGEING_BUCKETS, "total"] as const) expect(c.suppliers.reduce((n, s) => n + s[k], 0)).toBe(c.totals[k]);
    }
  };

  it.each([TODAY, "2027-01-30", "2027-01-31", "2027-06-01"])("buckets sum to each supplier's total and suppliers sum to the totals on %s", (d) => sumCheck(d));

  it("screen on seed: one table per currency (INR, USD), with not-due amounts and totals", async () => {
    as("usr-farah");
    await dueNumbers();
    openTab("AP ageing");
    const inr = await screen.findByRole("table", { name: "AP ageing in INR" });
    const usd = screen.getByRole("table", { name: "AP ageing in USD" });
    const foot = (t: HTMLElement) => cells(t.querySelector("tfoot tr")!);
    // Supplier, Not due, 1–30, 31–60, 61–90, 90+, Total
    expect(foot(inr)).toEqual(["Total", "508888.80", "0.00", "0.00", "0.00", "0.00", "508888.80"]);
    expect(foot(usd)).toEqual(["Total", "3213.00", "0.00", "0.00", "0.00", "0.00", "3213.00"]);
    expect(within(inr).getByText("PackCraft Bhiwandi")).toBeInTheDocument();
    expect(within(inr).getByText("Shree Textiles Surat")).toBeInTheDocument();
    expect(within(usd).getByText("Meghna Knit Fabrics Dhaka")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "AP ageing in EUR" })).not.toBeInTheDocument();
  });

  it("30 days past due is 1–30, 31 days is 31–60 (both sides of the boundary)", async () => {
    clock("2027-01-30T10:00:00+05:30");
    const { unmount } = as("usr-farah");
    await dueNumbers();
    openTab("AP ageing");
    const pack = (t: HTMLElement) => cells(within(t).getByText("PackCraft Bhiwandi").closest("tr")!);
    expect(pack(await screen.findByRole("table", { name: "AP ageing in INR" }))).toEqual(["PackCraft Bhiwandi", "0.00", "23788.80", "0.00", "0.00", "0.00", "23788.80"]);
    unmount();
    clock("2027-01-31T10:00:00+05:30");
    as("usr-farah");
    await dueNumbers();
    openTab("AP ageing");
    expect(pack(await screen.findByRole("table", { name: "AP ageing in INR" }))).toEqual(["PackCraft Bhiwandi", "0.00", "0.00", "23788.80", "0.00", "0.00", "23788.80"]);
  });

  it("an open debit note is a negative amount aged from the day it was raised", async () => {
    await returnRepo.update("ret-dn-1", { status: "acknowledged" });
    as("usr-farah");
    await dueNumbers();
    openTab("AP ageing");
    const inr = await screen.findByRole("table", { name: "AP ageing in INR" });
    const shree = cells(within(inr).getByText("Shree Textiles Surat").closest("tr")!);
    expect(shree).toEqual(["Shree Textiles Surat", "485100.00", "-195300.00", "0.00", "0.00", "0.00", "289800.00"]);
  });
});

describe("open credits (acknowledged debit notes not applied)", () => {
  const creditsTable = async () => {
    as("usr-farah");
    await dueNumbers();
    openTab("Open credits");
    return screen.findByRole("table", { name: "Open credits" });
  };

  it("seed has none: raised debit notes and acknowledged non-debit notes are not credits", async () => {
    await creditsTable();
    expect(screen.getByText("No open credits.")).toBeInTheDocument();
    for (const n of ["DN-000001", "DN-000002", "CNR-000001", "GRT-000001"]) expect(screen.queryByText(n)).not.toBeInTheDocument();
  });

  it("an acknowledged debit note shows with its credit including tax", async () => {
    await returnRepo.update("ret-dn-1", { status: "acknowledged" });
    const t = await creditsTable();
    const row = (await within(t).findByText("DN-000001")).closest("tr")!;
    expect(cells(row)[0]).toBe("Shree Textiles Surat");
    expect(cells(row)[3]).toBe("195300.00 INR"); // 600 x 310 + 5%
    expect(bodyRows(t)).toHaveLength(1);
  });

  it("a settled debit note is not a credit", async () => {
    await returnRepo.update("ret-dn-1", { status: "settled" });
    await creditsTable();
    expect(screen.getByText("No open credits.")).toBeInTheDocument();
  });

  it.each(["draft", "paid"] as const)("an acknowledged debit note used by a %s run is not open", async (status) => {
    await returnRepo.update("ret-dn-1", { status: "acknowledged" });
    await runRepo.create(run(status, [], ["ret-dn-1"]));
    await creditsTable();
    expect(screen.getByText("No open credits.")).toBeInTheDocument();
  });

  it("a cancelled run gives the credit back", async () => {
    await returnRepo.update("ret-dn-1", { status: "acknowledged" });
    await runRepo.create(run("cancelled", [], ["ret-dn-1"]));
    const t = await creditsTable();
    expect(await within(t).findByText("DN-000001")).toBeInTheDocument();
  });
});

describe("GRNI rows", () => {
  const seedPos = pos as unknown as PurchaseOrder[];
  const withPo = (id: string, over: Partial<PurchaseOrder>) => ({ ...poOf(id), ...over });

  it("seed: exactly the received-not-invoiced lines, none from draft/pending/cancelled, none fully or over-invoiced", () => {
    const rows = grniRows(seedPos, rates, TODAY);
    expect(rows.map((r) => [r.lineId, r.qty, r.currency, r.valueMinor])).toEqual([
      ["po-in-000208-l1", 400, "INR", 12_400_000],
      ["po-in-000210-l1", 3000, "INR", 1_260_000],
      ["po-in-000225-l1", 300, "INR", 2_850_000],
      ["po-sg-000001-l1", 300, "EUR", 930_000],
      ["po-sg-000011-l1", 400, "USD", 36_000],
    ]);
    expect(rows.some((r) => r.poId === "po-in-000212")).toBe(false); // invoiced 1200 > received 1080
  });

  it.each(["draft", "pending-approval", "cancelled"] as const)("a %s PO with received goods is left out", (status) => {
    expect(grniRows([withPo("po-sg-000011", { status })], rates, TODAY)).toEqual([]);
  });

  it("fully invoiced lines are left out; one unit short is kept", () => {
    const l = poOf("po-sg-000011").lines[0];
    expect(grniRows([withPo("po-sg-000011", { lines: [{ ...l, invoicedQty: 400 }] })], rates, TODAY)).toEqual([]);
    expect(grniRows([withPo("po-sg-000011", { lines: [{ ...l, invoicedQty: 399 }] })], rates, TODAY).map((r) => r.qty)).toEqual([1]);
  });

  it("value is after discount, before tax", () => {
    const l = poOf("po-sg-000011").lines[0];
    const [r] = grniRows([withPo("po-sg-000011", { lines: [{ ...l, discountPct: 10 }] })], rates, TODAY);
    expect(r.valueMinor).toBe(32_400); // 400 x 0.90 x 0.9
  });

  it("SGD uses rateOn at today: the newest rate on or before today, inverse for INR, 1 for SGD", () => {
    const usd = (d: string) => grniRows([poOf("po-sg-000011")], rates, d)[0].sgdMinor;
    expect(usd("2026-12-07")).toBe(48_240); // 1.34
    expect(usd("2026-12-08")).toBe(48_600); // 1.35
    const inr = grniRows([poOf("po-in-000208")], rates, TODAY)[0];
    expect(inr.sgdMinor).toBe(convertUnits(12_400_000, rateOn(rates, "INR", "SGD", TODAY)!));
    const sgd = grniRows([withPo("po-sg-000011", { currency: "SGD" })], [], TODAY)[0];
    expect(sgd.sgdMinor).toBe(sgd.valueMinor);
  });

  it("no rate on or before today leaves SGD undefined", () => {
    expect(grniRows([poOf("po-sg-000011")], rates, "2026-10-31")[0].sgdMinor).toBeUndefined();
    expect(grniRows([poOf("po-sg-000011")], [], TODAY)[0].sgdMinor).toBeUndefined();
  });

  it("empty input gives no rows", () => {
    expect(grniRows([], rates, TODAY)).toEqual([]);
  });
});

describe("GRNI screen", () => {
  const grniTable = async () => {
    as("usr-farah");
    await dueNumbers();
    openTab("GRNI");
    const t = await screen.findByRole("table", { name: "Received, not yet invoiced" });
    await within(t).findByText("PO-SG-000011");
    return t;
  };
  const rowOf = (t: HTMLElement, po: string) => cells(within(t).getByText(po).closest("tr")!);

  it("shows qty, value in PO currency, SGD at today's rate, INR only for co-in INR orders", async () => {
    const t = await grniTable();
    // Order, Supplier, Line, Qty, Value, In SGD, In INR
    const usd = rowOf(t, "PO-SG-000011");
    expect(usd[3]).toBe("400");
    expect(usd[4]).toBe("360.00 USD");
    expect(usd[5]).toBe("486.00 SGD");
    expect(usd[6]).toBe("—");
    expect(rowOf(t, "PO-SG-000001").slice(4)).toEqual(["9300.00 EUR", "13392.00 SGD", "—"]);
    const inr = rowOf(t, "PO-IN-000208");
    expect(inr[4]).toBe("124000.00 INR");
    expect(inr[5]).toBe(`${formatMinor(convertUnits(toMinor(124_000, "INR"), rateOn(rates, "INR", "SGD", TODAY)!), "SGD")} SGD`);
    expect(inr[6]).toBe("124000.00 INR");
    expect(bodyRows(t)).toHaveLength(5);
  });

  it('with no rate yet (before the first rate day) the SGD column shows "No rate"', async () => {
    clock("2026-10-15T10:00:00+05:30");
    const t = await grniTable();
    for (const r of bodyRows(t)) expect(cells(r)[5]).toBe("No rate");
  });
});

describe("access and read-only (AC 4)", () => {
  it.each([
    ["usr-farah", true],
    ["usr-sujith", true],
    ["usr-anil", true],
    ["usr-kabir", false],
    ["usr-priya", false],
  ] as const)("guard at /money/payables: %s sees=%s", async (user, sees) => {
    as(
      user,
      <AreaGuard>
        <PayablesRoute />
      </AreaGuard>,
    );
    if (sees) {
      expect(await screen.findByRole("heading", { level: 1, name: "Payables" })).toBeInTheDocument();
      expect(await dueNumbers()).toEqual(["INV-000004", "INV-000005"]);
    } else {
      expect(screen.getByText("You don't have access to Money.")).toBeInTheDocument();
      expect(screen.queryByRole("heading", { level: 1, name: "Payables" })).not.toBeInTheDocument();
    }
  });

  it.each([["usr-farah"], ["usr-sujith"], ["usr-anil"]])("%s: no inputs and no edit/action buttons on any tab", async (user) => {
    await returnRepo.update("ret-dn-1", { status: "acknowledged" });
    as(user);
    await dueNumbers();
    const noActions = () => {
      expect(screen.queryAllByRole("textbox")).toHaveLength(0);
      expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
      expect(screen.queryByRole("button", { name: /\b(edit|save|delete|remove|approve|mark|make|new|add|create|pay|cancel)\b/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /\b(edit|new|add|create)\b/i })).not.toBeInTheDocument();
    };
    noActions();
    for (const tab of ["AP ageing", "Open credits", "GRNI"]) {
      openTab(tab);
      expect(screen.getByRole("tab", { name: tab, selected: true })).toBeInTheDocument();
      noActions();
    }
  });
});

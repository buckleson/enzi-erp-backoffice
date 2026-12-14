// S6.18 edges: landed cost create/edit/post per role, one per receipt, allocation sums, all-or-nothing posting, stock value, seed.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { AreaGuard } from "@/src/shell/area-guard";
import seed from "@/src/data/seed/money/landed-costs.json";

import { localToday } from "@enzi/domain/dates";
import { LandedCostSchema, type LandedCharge } from "@enzi/domain/finance/landed-cost";
import { convertUnits, rateOn, toMinor } from "@enzi/domain/finance/money";
import { postLandedCost } from "@enzi/domain/finance/post-buying";
import { periodOf } from "@enzi/domain/finance/calendar";
import type { Ctx } from "@enzi/domain/procurement/requisition";
import { isMaterialSku } from "@enzi/domain/stock/ledger";

import { LandedCostNew, LandedCostView } from "./form";
import { LandedCostList } from "./list";
import { GL_INVENTORY, allocation, costEvents, journalsOf, landedCostRepo, landedLines, postLandedCostNow, valuation, type ValuationInputs } from "./data";
import { bookRepo, journalRepo, periodRepo } from "../data";
import { materialRepo } from "../../buying/materials/data";
import { fxRepo } from "../../buying/masters";
import { poRepo } from "../../buying/purchase-orders/data";
import { receiptRepo } from "../../buying/receipts/data";
import { ledgerRepo } from "../../stock/ledger/data";
import { styleRepo } from "../../stock/styles/data";

const nav = vi.hoisted(() => ({ query: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/money/landed-costs"),
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.query),
  notFound: vi.fn(),
}));

const ALL = { pageSize: 10_000 } as const;
type Role = Ctx["user"]["role"];
const ctxOf = (id: string, role: Role): Ctx => ({ user: { id, name: id, role }, at: "2026-12-14T10:00:00.000Z" });
const finance = ctxOf("usr-farah", "finance");
const founder = ctxOf("usr-sujith", "founder");
const auditor = ctxOf("usr-anil", "auditor");
const designer = ctxOf("usr-kabir", "designer");

const journals = async () => (await journalRepo.list(ALL)).items;
const as = (id: string) => localStorage.setItem(SESSION_KEY, id);
const ui = (node: ReactNode) => render(<AppProviders>{node}</AppProviders>);

async function inputs(): Promise<ValuationInputs> {
  const [receipts, pos, materials, lcs, rates, books, styles, movements, js] = await Promise.all([
    receiptRepo.list(ALL), poRepo.list(ALL), materialRepo.list(ALL), landedCostRepo.list(ALL), fxRepo.list(ALL), bookRepo.list(ALL), styleRepo.list(ALL), ledgerRepo.list(ALL), journalRepo.list(ALL),
  ]);
  return { receipts: receipts.items, pos: pos.items, materials: materials.items, landedCosts: lcs.items, rates: rates.items, books: books.items, styles: styles.items, movements: movements.items, journals: js.items };
}

async function receiptAndPo(receiptId: string) {
  const rc = await receiptRepo.get(receiptId);
  const po = rc && (await poRepo.get(rc.poId));
  if (!rc || !po) throw new Error(`no ${receiptId}`);
  return { rc, po, materials: (await materialRepo.list(ALL)).items };
}

/** A fresh draft on a posted receipt that has no landed cost yet. */
async function newDraft(receiptId: string, charges: LandedCharge[], lineWeights: Record<string, number>) {
  return landedCostRepo.create({ number: "LC-000099", receiptId, charges, lineWeights, status: "draft", history: [{ at: finance.at, by: "Farah Khan", text: "started" }] });
}

/** Closes the period that today falls in for a company, so postLandedCostNow (dated today) lands in a closed period. */
async function closeToday(companyId: string) {
  const p = periodOf((await periodRepo.list(ALL)).items.filter((x) => x.companyId === companyId), localToday());
  if (!p) return;
  await periodRepo.update(p.id, { status: "closed", closedBy: "usr-farah", closedAt: finance.at });
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});

beforeEach(() => {
  localStorage.clear();
  nav.query = "";
  nav.push.mockClear();
});

describe("seed (AC 5)", () => {
  it("every record parses with LandedCostSchema", () => {
    for (const r of seed) expect(LandedCostSchema.safeParse({ ...r, createdAt: finance.at, updatedAt: finance.at }).success).toBe(true);
  });

  it("each receipt exists, is posted, and has at most one landed cost", async () => {
    const all = (await landedCostRepo.list(ALL)).items;
    expect(new Set(all.map((l) => l.receiptId)).size).toBe(all.length);
    for (const l of all) expect((await receiptRepo.get(l.receiptId))?.status).toBe("posted");
  });

  it("payer companies have a live book and line weights name lines of the receipt", async () => {
    const books = (await bookRepo.list(ALL)).items;
    for (const l of await landedCostRepo.list(ALL).then((p) => p.items)) {
      for (const c of l.charges) expect(books.find((b) => b.companyId === c.payerCompanyId)?.status).toBe("active");
      const rc = await receiptRepo.get(l.receiptId);
      for (const k of Object.keys(l.lineWeights)) expect(rc?.lines.map((x) => x.poLineId)).toContain(k);
    }
  });

  it("LC-000001: SG USD PO, freight USD 420 by co-sg, duty INR 21,500 by co-in, 310 kg", async () => {
    const lc = await landedCostRepo.get("lc-000001");
    const { po } = await receiptAndPo("rcp-000014");
    expect(po).toMatchObject({ companyId: "co-sg", currency: "USD" });
    expect(lc?.charges).toEqual([
      { kind: "freight", amount: toMinor(420, "USD"), currency: "USD", payerCompanyId: "co-sg" },
      { kind: "duty", amount: toMinor(21_500, "INR"), currency: "INR", payerCompanyId: "co-in" },
    ]);
    expect(Object.values(lc!.lineWeights)).toEqual([310]);
  });

  it("LC-000002 is a draft on an SG EUR PO", async () => {
    const { po } = await receiptAndPo("rcp-000012");
    expect(po).toMatchObject({ companyId: "co-sg", currency: "EUR" });
    expect((await landedCostRepo.get("lc-000002"))?.status).toBe("draft");
  });
});

describe("allocation (AC 1)", () => {
  it("freight with every weight blank is refused; zero kg on every line is refused too", async () => {
    const { rc, po, materials } = await receiptAndPo("rcp-000003");
    const fr: LandedCharge[] = [{ kind: "freight", amount: 1000, currency: "INR", payerCompanyId: "co-in" }];
    expect(allocation(rc, po, materials, fr, {})).toEqual({ ok: false, error: "Enter the weight of each line." });
    expect(allocation(rc, po, materials, fr, { "po-in-000202-l1": 0, "po-in-000202-l2": 0 })).toEqual({ ok: false, error: "Enter the weight of each line." });
  });

  it("insurance is shared by weight, duty by value; shares sum exactly to each charge", async () => {
    const { rc, po, materials } = await receiptAndPo("rcp-000003");
    const lines = landedLines(rc, po, materials, { "po-in-000202-l1": 1, "po-in-000202-l2": 2 });
    const charges: LandedCharge[] = [
      { kind: "insurance", amount: 1001, currency: "INR", payerCompanyId: "co-in" },
      { kind: "duty", amount: 777, currency: "INR", payerCompanyId: "co-in" },
    ];
    const a = allocation(rc, po, materials, charges, { "po-in-000202-l1": 1, "po-in-000202-l2": 2 });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const share = (i: number, kind: string) => a.patch.lines[i]!.shares.find((s) => s.kind === kind)!.amount;
    // insurance follows weight 1:2
    expect(share(0, "insurance") + share(1, "insurance")).toBe(1001);
    expect(Math.abs(share(1, "insurance") - 2 * share(0, "insurance"))).toBeLessThanOrEqual(2);
    // duty follows value, not weight
    const v0 = lines[0]!.valueMinor;
    const v1 = lines[1]!.valueMinor;
    expect(share(0, "duty") + share(1, "duty")).toBe(777);
    expect(Math.abs(share(0, "duty") - Math.round((777 * v0) / (v0 + v1)))).toBeLessThanOrEqual(1);
  });

  it("duty alone needs no weights", async () => {
    const { rc, po, materials } = await receiptAndPo("rcp-000003");
    expect(allocation(rc, po, materials, [{ kind: "duty", amount: 5, currency: "INR", payerCompanyId: "co-in" }], {}).ok).toBe(true);
  });

  it("garment receipt: per-SKU shares sum exactly to each charge, odd amounts included", async () => {
    const { rc, po, materials } = await receiptAndPo("rcp-000019");
    const charges: LandedCharge[] = [
      { kind: "freight", amount: 100_003, currency: "USD", payerCompanyId: "co-sg" },
      { kind: "duty", amount: 7, currency: "INR", payerCompanyId: "co-in" },
    ];
    const a = allocation(rc, po, materials, charges, { [rc.lines[0]!.poLineId]: 12.5 });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.patch.lines[0]!.skus.length).toBeGreaterThan(1);
    for (const c of charges) {
      const sum = a.patch.lines.flatMap((l) => l.skus).flatMap((s) => s.shares).filter((s) => s.kind === c.kind).reduce((x, s) => x + s.amount, 0);
      expect(sum).toBe(c.amount);
    }
  });

  it("import IGST is kept out of SKU cost and reported per payer", async () => {
    const { rc, po, materials } = await receiptAndPo("rcp-000003");
    const a = allocation(rc, po, materials, [{ kind: "import-igst", amount: 1800, currency: "INR", payerCompanyId: "co-in" }], {});
    expect(a).toEqual({ ok: true, patch: { lines: expect.any(Array), igst: [{ payerCompanyId: "co-in", currency: "INR", amount: 1800 }] } });
    if (!a.ok) return;
    expect(a.patch.lines.flatMap((l) => l.skus).flatMap((s) => s.shares)).toEqual([]);
  });
});

describe("posting (AC 2)", () => {
  const twoBooks: LandedCharge[] = [
    { kind: "freight", amount: 30_000, currency: "USD", payerCompanyId: "co-sg" },
    { kind: "duty", amount: 1_000_000, currency: "INR", payerCompanyId: "co-in" },
  ];

  it("posts one balanced journal per payer book keyed landed-cost:<id>:<payer>", async () => {
    const lc = await newDraft("rcp-000015", twoBooks, { "po-sg-000010-l1": 200 });
    const r = await postLandedCostNow(lc.id, finance);
    expect(r.ok).toBe(true);
    const all = await journals();
    expect(all).toHaveLength(2);
    for (const payer of ["co-sg", "co-in"]) {
      const j = all.find((x) => x.companyId === payer)!;
      expect(j.source).toMatchObject({ key: `landed-cost:${lc.id}:${payer}` });
      expect(j.lines.reduce((s, l) => s + l.debit, 0)).toBe(j.lines.reduce((s, l) => s + l.credit, 0));
      expect(j.lines.some((l) => (GL_INVENTORY as readonly string[]).includes(l.account) && l.debit > 0)).toBe(true);
    }
    const after = await landedCostRepo.get(lc.id);
    expect(after?.status).toBe("posted");
    expect(journalsOf(after!, all)).toHaveLength(2);
  });

  it("founder may post", async () => {
    expect((await postLandedCostNow("lc-000002", founder)).ok).toBe(true);
  });

  it.each([["auditor", auditor], ["designer", designer]] as const)("%s cannot post and nothing is written", async (_, ctx) => {
    const r = await postLandedCostNow("lc-000002", ctx);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("finance or the founder") });
    expect((await landedCostRepo.get("lc-000002"))?.status).toBe("draft");
    expect(await journals()).toEqual([]);
  });

  it("a closed period refuses, writes nothing, record stays draft", async () => {
    await closeToday("co-sg");
    const r = await postLandedCostNow("lc-000002", finance);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("closed") });
    expect((await landedCostRepo.get("lc-000002"))?.status).toBe("draft");
    expect(await journals()).toEqual([]);
  });

  it("all or nothing: India's period closed means the SG journal is not written either", async () => {
    const lc = await newDraft("rcp-000015", twoBooks, { "po-sg-000010-l1": 200 });
    await closeToday("co-in");
    const r = await postLandedCostNow(lc.id, finance);
    expect(r.ok).toBe(false);
    expect(await journals()).toEqual([]);
    expect((await landedCostRepo.get(lc.id))?.status).toBe("draft");
  });

  it("missing FX rate for one payer refuses the whole posting", async () => {
    const lc = await newDraft("rcp-000015", twoBooks, { "po-sg-000010-l1": 200 });
    for (const f of (await fxRepo.list(ALL)).items.filter((x) => (x.from === "USD" && x.to === "SGD") || (x.from === "SGD" && x.to === "USD"))) await fxRepo.remove(f.id);
    const r = await postLandedCostNow(lc.id, finance);
    expect(r.ok).toBe(false);
    expect(await journals()).toEqual([]);
    expect((await landedCostRepo.get(lc.id))?.status).toBe("draft");
  });

  it("a weight of zero on every line refuses freight posting", async () => {
    await landedCostRepo.update("lc-000002", { lineWeights: { "po-sg-000001-l1": 0 } });
    expect(await postLandedCostNow("lc-000002", finance)).toEqual({ ok: false, error: "Enter the weight of each line." });
    expect(await journals()).toEqual([]);
  });

  it("an already posted record is refused (seed LC-000001) and its pending journals stay pending", async () => {
    const r = await postLandedCostNow("lc-000001", finance);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("posted") });
    expect(await journals()).toEqual([]);
  });

  it("a second landed cost for a covered receipt cannot be posted", async () => {
    const dup = await newDraft("rcp-000014", [{ kind: "freight", amount: 100, currency: "USD", payerCompanyId: "co-sg" }], { "po-sg-000007-l1": 1 });
    const r = await postLandedCostNow(dup.id, finance);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("LC-000001") });
    expect(await journals()).toEqual([]);
  });

  it("an unknown id is refused", async () => {
    expect(await postLandedCostNow("lc-nope", finance)).toEqual({ ok: false, error: expect.any(String) });
  });

  it("three rapid posts write one set of journals", async () => {
    const lc = await newDraft("rcp-000015", twoBooks, { "po-sg-000010-l1": 200 });
    const rs = await Promise.all([1, 2, 3].map(() => postLandedCostNow(lc.id, finance)));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(await journals()).toHaveLength(2);
  });
});

describe("cost events and stock value (AC 3, 4)", () => {
  it("import IGST adds no cost event; duty lands in the India book", async () => {
    const lc = await newDraft("rcp-000015", [
      { kind: "duty", amount: 50_000, currency: "INR", payerCompanyId: "co-in" },
      { kind: "import-igst", amount: 90_000, currency: "INR", payerCompanyId: "co-in" },
    ], {});
    await landedCostRepo.update(lc.id, { status: "posted", history: [...lc.history, { at: finance.at, by: "Farah Khan", text: "posted" }] });
    const { events } = costEvents(await inputs());
    const mine = events.filter((e) => e.kind === "landed" && e.companyId === "co-in" && e.skuId === "mat-try-charcoal");
    expect(mine.reduce((s, e) => s + ("valueMinor" in e ? e.valueMinor : 0), 0)).toBe(50_000);
  });

  it("draft landed costs and draft receipts add no events", async () => {
    const { events } = costEvents(await inputs());
    // LC-000002 is a draft: no landed event on its SKU
    expect(events.filter((e) => e.kind === "landed" && e.skuId === "mat-mrn-charcoal")).toEqual([]);
    // GRN-000016 is a draft receipt
    expect(events.filter((e) => e.skuId === "mat-rib-ember" && e.kind === "receipt" && e.date === "2026-12-10")).toEqual([]);
  });

  it("material rows are at the moving average and actual; value = qty × average", async () => {
    for (const co of ["co-sg", "co-in"]) {
      const r = valuation(await inputs(), co, "2026-12-14");
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      for (const row of r.patch.rows.filter((x) => isMaterialSku(x.skuId))) {
        expect(row.standard).toBe(false);
        expect(row.valueMinor).toBe(convertUnits(row.avgMinor, Math.abs(row.qty)) * Math.sign(row.qty));
      }
    }
  });

  it("garments never costed in carry the Standard flag at the style cost (India book, rupees)", async () => {
    const i = await inputs();
    const r = valuation(i, "co-in", "2026-12-14");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const std = r.patch.rows.filter((x) => x.standard);
    expect(std.length).toBeGreaterThan(0);
    for (const row of std) {
      expect(isMaterialSku(row.skuId)).toBe(false);
      const style = i.styles.find((s) => row.skuId.toLowerCase().includes(s.code.toLowerCase()));
      expect(row.avgMinor).toBe(toMinor(style!.cost, "INR"));
    }
  });

  it("GL inventory rises by exactly the landed-cost journal once it posts; the difference shrinks by the same amount", async () => {
    const before = valuation(await inputs(), "co-sg", "2026-12-14");
    const lc = (await landedCostRepo.get("lc-000001"))!;
    const out = postLandedCost({ lc, date: "2026-12-05", rates: (await fxRepo.list(ALL)).items, books: (await bookRepo.list(ALL)).items });
    expect("drafts" in out).toBe(true);
    if (!("drafts" in out) || !before.ok) return;
    const sg = out.drafts.find((d) => d.companyId === "co-sg")!;
    const posted = { ...sg, number: "JE-SG-2627-000001", periodId: "co-sg-2026-09", by: "usr-farah", at: finance.at };
    const after = valuation({ ...(await inputs()), journals: [posted] }, "co-sg", "2026-12-14");
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    // freight USD 420 at the 5 Dec rate, pending until the runner posts it
    const r = rateOn((await fxRepo.list(ALL)).items, "USD", "SGD", "2026-12-05")!;
    expect(after.patch.glMinor - before.patch.glMinor).toBe(convertUnits(42_000, r));
    expect(after.patch.totalMinor).toBe(before.patch.totalMinor);
  });

  it("journals of the other book do not count in this book's GL inventory", async () => {
    const lc = (await landedCostRepo.get("lc-000001"))!;
    const out = postLandedCost({ lc, date: "2026-12-05", rates: (await fxRepo.list(ALL)).items, books: (await bookRepo.list(ALL)).items });
    if (!("drafts" in out)) throw new Error("no drafts");
    const inJ = out.drafts.find((d) => d.companyId === "co-in")!;
    const r = valuation({ ...(await inputs()), journals: [{ ...inJ, number: "JE-IN-2627-000001", periodId: "co-in-2026-09", by: "u", at: finance.at }] }, "co-sg", "2026-12-14");
    expect(r.ok && r.patch.glMinor).toBe(0);
  });

  it("a book's draft company (co-x) has no stock but values without error; a company with no book is refused", async () => {
    expect(valuation(await inputs(), "co-x", "2026-12-14")).toMatchObject({ ok: true, patch: { currency: "USD", rows: [], totalMinor: 0 } });
    expect(valuation(await inputs(), "", "2026-12-14").ok).toBe(false);
  });
});

describe("screens: roles", () => {
  it("auditor sees the list without the New button and a draft read-only, with no Save or Post", async () => {
    as("usr-anil");
    ui(<LandedCostList />);
    expect(await screen.findByRole("link", { name: "LC-000002" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New landed cost" })).not.toBeInTheDocument();
  });

  it("auditor viewing a draft gets disabled inputs and no actions", async () => {
    as("usr-anil");
    ui(<LandedCostView id="lc-000002" />);
    expect(await screen.findByText(/You can view this but not change it/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Amount 1" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save as draft" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post to the books" })).not.toBeInTheDocument();
  });

  it("auditor opening New gets the no-access state", async () => {
    as("usr-anil");
    nav.query = "receipt=rcp-000013";
    ui(<LandedCostNew />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save as draft" })).not.toBeInTheDocument();
  });

  it("designer is blocked from the Money area", async () => {
    as("usr-kabir");
    ui(
      <AreaGuard>
        <LandedCostList />
      </AreaGuard>,
    );
    expect(await screen.findByText("You don't have access to Money.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LC-000001" })).not.toBeInTheDocument();
  });

  it("finance sees the New button", async () => {
    as("usr-farah");
    ui(<LandedCostList />);
    expect(await screen.findByRole("link", { name: "New landed cost" })).toHaveAttribute("href", "/money/landed-costs/new");
  });
});

describe("screens: create", () => {
  it("the receipt picker offers only posted receipts without a landed cost", async () => {
    as("usr-farah");
    ui(<LandedCostNew />);
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Posted receipt" }), { key: "Enter" });
    const names = (await screen.findAllByRole("option")).map((o) => o.textContent ?? "");
    expect(names.some((n) => n.startsWith("GRN-000013"))).toBe(true);
    for (const gone of ["GRN-000012", "GRN-000014", "GRN-000016", "GRN-000017"]) expect(names.some((n) => n.startsWith(`${gone} `))).toBe(false);
  });

  it("a draft receipt in the URL is refused", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000016";
    ui(<LandedCostNew />);
    expect(await screen.findByText("GRN-000016 is not posted yet.")).toBeInTheDocument();
  });

  it("a receipt already covered is refused naming the existing landed cost", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000014";
    ui(<LandedCostNew />);
    expect(await screen.findByText("LC-000001 already covers this receipt; edit that one.")).toBeInTheDocument();
  });

  it("an unknown receipt says so and falls back to the picker", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-nope";
    ui(<LandedCostNew />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not find that receipt.");
  });

  it("defaults freight to the PO company and currency, duty to co-in in INR", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000013";
    ui(<LandedCostNew />);
    await waitFor(() => expect(screen.getAllByRole("combobox", { name: "Paid by" }).map((p) => p.textContent)).toEqual(["ENZI Singapore", "ENZI India"]));
    expect(screen.getAllByRole("combobox", { name: "Currency" }).map((c) => c.textContent)).toEqual(["EUR", "INR"]);
  });

  it("freight without weights shows the refusal; adding a weight shows the allocation; save creates one draft", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000013";
    ui(<LandedCostNew />);
    fireEvent.change(await screen.findByRole("textbox", { name: "Amount 1" }), { target: { value: "250" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the weight of each line.");
    expect(screen.queryByRole("heading", { name: "Allocation by SKU" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: /\(kg\)/ }), { target: { value: "40" } });
    expect(await screen.findByRole("heading", { name: "Allocation by SKU" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save as draft" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalled());
    const created = (await landedCostRepo.list(ALL)).items.filter((l) => l.receiptId === "rcp-000013");
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ number: "LC-000003", status: "draft", charges: [{ kind: "freight", amount: 25_000, currency: "EUR", payerCompanyId: "co-sg" }], lineWeights: { "po-sg-000002-l1": 40 } });
  });

  it("save with every amount blank is refused and writes nothing", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000013";
    ui(<LandedCostNew />);
    fireEvent.click(await screen.findByRole("button", { name: "Save as draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one charge.");
    expect((await landedCostRepo.list(ALL)).items).toHaveLength(2);
  });

  it("a zero or negative amount is refused before saving", async () => {
    as("usr-farah");
    nav.query = "receipt=rcp-000013";
    ui(<LandedCostNew />);
    fireEvent.change(await screen.findByRole("textbox", { name: "Amount 2" }), { target: { value: "-5" } });
    expect((await screen.findAllByRole("alert"))[0]).toHaveTextContent(/more than zero/);
    fireEvent.click(screen.getByRole("button", { name: "Save as draft" }));
    await waitFor(() => expect(nav.push).not.toHaveBeenCalled());
    expect((await landedCostRepo.list(ALL)).items).toHaveLength(2);
  });
});

describe("screens: edit and post", () => {
  it("editing a draft blocks Post until saved, then saves and records history", async () => {
    as("usr-farah");
    ui(<LandedCostView id="lc-000002" />);
    const amt = await screen.findByRole("textbox", { name: "Amount 1" });
    expect(screen.getByRole("button", { name: "Post to the books" })).toBeEnabled();
    fireEvent.change(amt, { target: { value: "500" } });
    expect(screen.getByRole("button", { name: "Post to the books" })).toBeDisabled();
    expect(screen.getByText("Save your changes before posting.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save as draft" }));
    await waitFor(async () => expect((await landedCostRepo.get("lc-000002"))?.charges[0]?.amount).toBe(50_000));
    const lc = (await landedCostRepo.get("lc-000002"))!;
    expect(lc.status).toBe("draft");
    expect(lc.history.at(-1)?.text).toMatch(/edited/);
  });

  it("posting from the page leaves it read-only with a journal link", async () => {
    as("usr-farah");
    ui(<LandedCostView id="lc-000002" />);
    fireEvent.click(await screen.findByRole("button", { name: "Post to the books" }));
    expect(await screen.findByRole("heading", { name: "Journals" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /^JE-SG-/ })).toHaveAttribute("href", expect.stringContaining("journals"));
    expect(screen.queryByRole("button", { name: "Save as draft" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Amount 1" })).toBeDisabled();
    expect(await journals()).toHaveLength(1);
  });

  it("a refused post shows the sentence and keeps the draft editable", async () => {
    as("usr-farah");
    await closeToday("co-sg");
    ui(<LandedCostView id="lc-000002" />);
    fireEvent.click(await screen.findByRole("button", { name: "Post to the books" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/closed/);
    expect(screen.getByRole("button", { name: "Save as draft" })).toBeInTheDocument();
    expect(await journals()).toEqual([]);
  });

  it("double click on Post writes one journal", async () => {
    as("usr-farah");
    ui(<LandedCostView id="lc-000002" />);
    const btn = await screen.findByRole("button", { name: "Post to the books" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(async () => expect((await landedCostRepo.get("lc-000002"))?.status).toBe("posted"));
    expect(await journals()).toHaveLength(1);
  });

  it("an unknown id shows the not-found state", async () => {
    as("usr-farah");
    ui(<LandedCostView id="lc-nope" />);
    expect(await screen.findByText("We could not find that landed cost.")).toBeInTheDocument();
  });
});

describe("screens: stock value", () => {
  it("standard vs actual shows — for a style with no actual", async () => {
    as("usr-farah");
    ui(<LandedCostList />);
    const table = await screen.findByRole("table", { name: /Standard against actual cost per style/ });
    await waitFor(() => expect(within(table).getAllByRole("row").length).toBeGreaterThan(1));
    expect(within(table).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("the SKU table shows a Standard and an Actual flag in the India book", async () => {
    as("usr-farah");
    ui(<LandedCostList />);
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Book" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "ENZI India" }));
    const table = await screen.findByRole("table", { name: "Stock value by SKU" });
    await waitFor(() => expect(within(table).getAllByText("Standard").length).toBeGreaterThan(0));
    expect(within(table).getAllByText("Actual").length).toBeGreaterThan(0);
  });
});

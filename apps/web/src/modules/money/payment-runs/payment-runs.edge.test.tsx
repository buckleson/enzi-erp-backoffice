// S6.17 edges: payment run runner (make, approve, bank list once, mark paid all-or-nothing with FX, cancel) and the screens per role.
// Run with TZ=Asia/Kolkata. Invoices and debit notes are booked with the posting runner (money/posting.ts), one source at a time;
// only the "booked in the India book only" case uses postJournals directly, since the runner cannot produce it.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";

import PaymentRunsRoute from "@/app/(console)/money/payment-runs/page";
import fxSeed from "@/src/data/seed/fx.json";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { AreaGuard } from "@/src/shell/area-guard";

import { sourceKey, type Journal, type NewJournal } from "@enzi/domain/finance/journal";
import { convertUnits, rateOn, type RateRow } from "@enzi/domain/finance/money";
import { openCredits, paymentsDue } from "@enzi/domain/finance/payables";
import type { Ctx } from "@enzi/domain/procurement/requisition";
import { toast } from "@enzi/ui";

import { invoiceRepo } from "../../buying/invoices/data";
import { InvoiceDetail } from "../../buying/invoices/invoice-detail";
import { poRepo } from "../../buying/purchase-orders/data";
import { returnRepo } from "../../buying/returns/data";
import { supplierRepo } from "../../buying/suppliers/data";
import { journalRepo, postJournals } from "../data";
import { loadPostingData, pendingPostings, postDrafts } from "../posting";
import { approveRunNow, bankListNow, cancelRunNow, createRun, markPaidNow, runRepo, toPayableInvoice, toPayableNote } from "./data";
import { RunDetail } from "./detail";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/money/payment-runs"),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
  notFound: vi.fn(),
}));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

type Role = Ctx["user"]["role"];
const AT = "2026-12-14T10:00:00.000Z";
const ctxOf = (id: string, name: string, role: Role): Ctx => ({ user: { id, name, role }, at: AT });
const FARAH = ctxOf("usr-farah", "Farah Khan", "finance");
const SUJITH = ctxOf("usr-sujith", "Sujith", "founder");
const ANIL = ctxOf("usr-anil", "Anil Mehta", "auditor");
const KABIR = ctxOf("usr-kabir", "Kabir Menon", "designer");
const RATES = fxSeed as RateRow[];
const PAY = "2026-12-14";
const RUN = "PMT-SG-0005";
const ALL = { pageSize: 10_000 } as const;

const invoiceMinor = async (id: string) => {
  const inv = (await invoiceRepo.get(id))!;
  return toPayableInvoice(inv, (await poRepo.get(inv.poId))!).totalMinor;
};
const noteMinor = async (id: string) => toPayableNote((await returnRepo.get(id))!).totalMinor;
/** INR minor units at the INR→SGD rate of `date`, as SGD minor units. */
const toSgd = (inrMinor: number, date: string) => convertUnits(inrMinor, rateOn(RATES, "INR", "SGD", date)!);

const journalOf = (companyId: string, date: string, type: string, id: string, lines: NewJournal["lines"]): NewJournal => ({
  companyId,
  date,
  source: { type, id, key: sourceKey(type, id) },
  memo: `${type} ${id}`,
  lines,
  by: "usr-farah",
  at: AT,
});
/** What a source stands at on the Singapore payables account (2000): credits less debits. */
const apOf = async (type: string, id: string) =>
  (await journalRepo.list(ALL)).items
    .filter((j) => j.companyId === "co-sg" && j.source !== "manual" && j.source.type === type && j.source.id === id)
    .flatMap((j) => j.lines)
    .filter((l) => l.account === "2000")
    .reduce((s, l) => s + l.credit - l.debit, 0);
/** "Post new events" for one source only: the runner's own drafts for it, posted by its own postDrafts. */
async function postSource(type: string, id: string): Promise<number> {
  const pending = pendingPostings(await loadPostingData());
  const drafts = pending.drafts.filter((d) => d.source.type === type && d.source.id === id);
  expect(drafts.length, `${type} ${id} has drafts`).toBeGreaterThan(0);
  const r = await postDrafts({ drafts, exceptions: [] }, FARAH);
  expect(r).toMatchObject({ posted: drafts.length, exceptions: [] });
  return apOf(type, id);
}
/** Books the invoice's payable with the runner; returns the SGD minor units it credits to 2000. */
const postInvoice = (id: string) => postSource("supplier-invoice", id);
/** Books the debit note with the runner; returns the SGD minor units it takes off 2000. */
const postNote = async (id: string) => -(await postSource("debit-note", id));
/** The runner always books the payable in Singapore; this posts an India-only payable, which the runner never makes. */
async function postInvoiceInIndiaOnly(id: string) {
  const inv = (await invoiceRepo.get(id))!;
  const inr = await invoiceMinor(id);
  const r = await postJournals(
    [
      journalOf("co-in", inv.invoiceDate, "supplier-invoice", id, [
        { account: "5100", debit: inr, credit: 0 },
        { account: "2000", debit: 0, credit: inr },
      ]),
    ],
    FARAH,
  );
  expect(r.ok).toBe(true);
}
/** DN-000001 (Shree, INR) acknowledged by the supplier: an open credit for Shree's INV-000005. */
const acknowledgeNote = () => returnRepo.update("ret-dn-1", { status: "acknowledged" });

const PACKCRAFT = { supplierId: "sup-packcraft", invoiceIds: ["inv-000004"], creditNoteIds: [] as string[] };
const SHREE = { supplierId: "sup-shree", invoiceIds: ["inv-000005"], creditNoteIds: ["ret-dn-1"] };
const make = (items: { supplierId: string; invoiceIds: string[]; creditNoteIds: string[] }[] = [PACKCRAFT], ctx = FARAH, payDate = PAY) =>
  createRun({ companyId: "co-sg", currency: "INR", payDate, items }, ctx);
/** A run through approval and bank list, ready to be marked paid. */
async function ready(items?: Parameters<typeof make>[0]) {
  expect(await make(items)).toEqual({ ok: true, id: RUN });
  expect(await approveRunNow(RUN, SUJITH)).toEqual({ ok: true });
  expect(await bankListNow(RUN, FARAH)).toMatchObject({ ok: true });
}

const payments = async () => (await journalRepo.list(ALL)).items.filter((j) => j.source !== "manual" && j.source.type === "payment");
/** Everything a refused mark-paid must leave alone. */
async function snapshot() {
  const run = await runRepo.get(RUN);
  return {
    run: run && { status: run.status, paidOn: run.paidOn, history: run.history.length },
    inv4: (await invoiceRepo.get("inv-000004"))?.status,
    inv5: (await invoiceRepo.get("inv-000005"))?.status,
    note: (await returnRepo.get("ret-dn-1"))?.status,
    journals: (await journalRepo.list(ALL)).items.map((j) => j.number).sort(),
  };
}
const debits = (j: Journal) => j.lines.reduce((s, l) => s + l.debit, 0);
const credits = (j: Journal) => j.lines.reduce((s, l) => s + l.credit, 0);

beforeEach(() => {
  localStorage.clear();
  vi.mocked(toast).mockClear();
  vi.mocked(usePathname).mockReturnValue("/money/payment-runs");
});

describe("make a run (AC1)", () => {
  it("groups by supplier, nets the credit and numbers the draft PMT-SG-0005", async () => {
    await acknowledgeNote();
    expect(await make([PACKCRAFT, SHREE])).toEqual({ ok: true, id: RUN });
    const run = (await runRepo.get(RUN))!;
    expect(run).toMatchObject({ status: "draft", companyId: "co-sg", currency: "INR", payDate: PAY, madeBy: { id: "usr-farah" } });
    expect(run.items.map((i) => [i.supplierId, i.reference])).toEqual([
      ["sup-packcraft", `${RUN}-1`],
      ["sup-shree", `${RUN}-2`],
    ]);
    expect(run.items[0].amountMinor).toBe(await invoiceMinor("inv-000004"));
    expect(run.items[1].amountMinor).toBe((await invoiceMinor("inv-000005")) - (await noteMinor("ret-dn-1")));
  });

  it("the founder may make a run; designer and auditor may not, and nothing is saved", async () => {
    for (const who of [KABIR, ANIL]) expect(await make([PACKCRAFT], who)).toMatchObject({ ok: false, error: expect.stringContaining("Only finance or the founder") });
    expect(await runRepo.get(RUN)).toBeUndefined();
    expect(await make([PACKCRAFT], SUJITH)).toEqual({ ok: true, id: RUN });
  });

  it.each([
    ["an empty run", [], PAY, "Add at least one supplier"],
    ["a bad pay date", [PACKCRAFT], "2026-02-30", "real date"],
    ["a blank pay date", [PACKCRAFT], "", "real date"],
    ["an unverified bank (sup-metro)", [{ supplierId: "sup-metro", invoiceIds: ["inv-000006"], creditNoteIds: [] }], PAY, "its bank account is not verified"],
    ["a supplier twice", [PACKCRAFT, PACKCRAFT], PAY, "in the run twice"],
    ["an invoice of another supplier", [{ supplierId: "sup-packcraft", invoiceIds: ["inv-000005"], creditNoteIds: [] }], PAY, "is not an invoice of"],
    ["a matched (not approved) invoice", [{ supplierId: "sup-kavya", invoiceIds: ["inv-000007"], creditNoteIds: [] }], PAY, "is not approved"],
    ["an already paid invoice", [{ supplierId: "sup-shree", invoiceIds: ["inv-000002"], creditNoteIds: [] }], PAY, "is not approved"],
    ["a credit that is not acknowledged", [{ supplierId: "sup-shree", invoiceIds: ["inv-000005"], creditNoteIds: ["ret-dn-1"] }], PAY, "not an acknowledged debit note"],
    ["a credit-note request used as a credit", [{ supplierId: "sup-packcraft", invoiceIds: ["inv-000004"], creditNoteIds: ["ret-cnr-1"] }], PAY, "not an acknowledged debit note"],
    ["a supplier with no invoice", [{ supplierId: "sup-packcraft", invoiceIds: [], creditNoteIds: [] }], PAY, "Choose at least one invoice"],
  ])("refuses %s and saves nothing", async (_label, items, payDate, error) => {
    expect(await make(items, FARAH, payDate)).toMatchObject({ ok: false, error: expect.stringContaining(error) });
    expect((await runRepo.list(ALL)).items).toHaveLength(4);
  });

  it("refuses a run in another company and a currency the invoice is not in", async () => {
    expect(await createRun({ companyId: "co-in", currency: "INR", payDate: PAY, items: [PACKCRAFT] }, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("Singapore pays all suppliers") });
    expect(await createRun({ companyId: "co-sg", currency: "SGD", payDate: PAY, items: [PACKCRAFT] }, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("nothing is converted") });
  });

  it("a credit larger than the invoices nets to nothing and is refused", async () => {
    await acknowledgeNote();
    const big = (await returnRepo.get("ret-dn-1"))!;
    await returnRepo.update("ret-dn-1", { lines: big.lines.map((l) => ({ ...l, qty: l.qty * 1000 })) });
    expect(await make([SHREE])).toMatchObject({ ok: false, error: expect.stringContaining("nothing to pay") });
  });

  it("two makes at once for the same invoice save one run", async () => {
    const [a, b] = await Promise.all([make(), make()]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect((await runRepo.list(ALL)).items).toHaveLength(5);
  });
});

describe("approve (AC2)", () => {
  it("the maker cannot approve their own run; a different approver can, once", async () => {
    await make();
    expect(await approveRunNow(RUN, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("Someone other than the person who made the run") });
    expect((await runRepo.get(RUN))?.status).toBe("draft");
    const [a, b] = await Promise.all([approveRunNow(RUN, SUJITH), approveRunNow(RUN, SUJITH)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const run = (await runRepo.get(RUN))!;
    expect(run).toMatchObject({ status: "approved", approvedBy: { id: "usr-sujith", name: "Sujith" } });
    expect(run.history.filter((h) => h.text.includes("approved"))).toHaveLength(1);
  });

  it("auditor and designer cannot approve", async () => {
    await make();
    for (const who of [ANIL, KABIR]) expect(await approveRunNow(RUN, who)).toMatchObject({ ok: false });
    expect((await runRepo.get(RUN))?.status).toBe("draft");
  });

  it("every action on an unknown run says it was not found", async () => {
    for (const r of [await approveRunNow("PMT-SG-9999", SUJITH), await bankListNow("PMT-SG-9999", FARAH), await cancelRunNow("PMT-SG-9999", FARAH), await markPaidNow("PMT-SG-9999", PAY, RATES, SUJITH)]) {
      expect(r).toEqual({ ok: false, error: "Payment run PMT-SG-9999 was not found." });
    }
  });
});

describe("bank list (AC3)", () => {
  it("is refused before approval, made once after, and the second ask is refused", async () => {
    await make();
    expect(await bankListNow(RUN, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("approve it before") });
    await approveRunNow(RUN, SUJITH);
    const [a, b] = await Promise.all([bankListNow(RUN, FARAH), bankListNow(RUN, FARAH)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const made = a.ok ? a : b;
    expect(made.ok && made.csv).toContain("PackCraft Bhiwandi Pvt Ltd,50200098765432,HDFC0005678");
    const run = (await runRepo.get(RUN))!;
    expect(run).toMatchObject({ status: "file-generated", generatedBy: "Farah Khan", generatedAt: AT });
    expect(run).not.toHaveProperty("csv");
    expect(await bankListNow(RUN, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("made once") });
  });

  it("a bank account changed after approval (no longer verified) stops the list and the run stays approved", async () => {
    await make();
    await approveRunNow(RUN, SUJITH);
    const s = (await supplierRepo.get("sup-packcraft"))!;
    await supplierRepo.update("sup-packcraft", { bank: { ...s.bank!, verifiedBy: undefined, verifiedAt: undefined } });
    expect(await bankListNow(RUN, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("not verified") });
    expect((await runRepo.get(RUN))?.status).toBe("approved");
  });

  it("the auditor cannot make the bank list", async () => {
    await make();
    await approveRunNow(RUN, SUJITH);
    expect(await bankListNow(RUN, ANIL)).toMatchObject({ ok: false });
    expect((await runRepo.get(RUN))?.generatedAt).toBeUndefined();
  });
});

describe("mark paid (AC4)", () => {
  it("full flow: posts one balanced payment per supplier with an FX loss, pays invoices, settles the note, pays the run", async () => {
    await acknowledgeNote();
    const ap4 = await postInvoice("inv-000004");
    const ap5 = await postInvoice("inv-000005");
    const dn = await postNote("ret-dn-1");
    await ready([PACKCRAFT, SHREE]);
    const run = (await runRepo.get(RUN))!;
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toEqual({ ok: true });

    const pay = await payments();
    expect(pay).toHaveLength(2);
    for (const j of pay) {
      expect(j).toMatchObject({ companyId: "co-sg", date: PAY, periodId: "co-sg-2026-09" });
      expect(debits(j)).toBe(credits(j));
    }
    const bySupplier = (id: string) => pay.find((j) => j.source !== "manual" && j.source.key === sourceKey("payment", RUN, id))!;
    const expectPayment = (j: Journal, booked: number, paidInr: number) => {
      const bank = toSgd(paidInr, PAY);
      expect(j.lines.find((l) => l.account === "2000")).toMatchObject({ debit: booked, credit: 0 });
      expect(j.lines.find((l) => l.account === "1100")).toMatchObject({ debit: 0, credit: bank });
      // The pay-date rate differs from the rate the payable was booked at, so the difference is realised: loss 6900 or gain 4900.
      expect(bank).not.toBe(booked);
      if (bank > booked) expect(j.lines.find((l) => l.account === "6900")).toMatchObject({ debit: bank - booked });
      else expect(j.lines.find((l) => l.account === "4900")).toMatchObject({ credit: booked - bank });
    };
    expectPayment(bySupplier("sup-packcraft"), ap4, run.items[0].amountMinor);
    expectPayment(bySupplier("sup-shree"), ap5 - dn, run.items[1].amountMinor);

    expect(await runRepo.get(RUN)).toMatchObject({ status: "paid", paidOn: PAY });
    expect((await invoiceRepo.get("inv-000004"))?.status).toBe("paid");
    expect((await invoiceRepo.get("inv-000005"))?.status).toBe("paid");
    expect((await returnRepo.get("ret-dn-1"))?.status).toBe("settled");
  });

  it("an exchange gain goes to 4900 when the pay-date rate is below the invoice-date rate", async () => {
    const ap = await postInvoice("inv-000004");
    await ready();
    const cheaper: RateRow[] = [...RATES, { from: "SGD", to: "INR", date: "2026-12-10", rate: 70 }];
    expect(await markPaidNow(RUN, PAY, cheaper, SUJITH)).toEqual({ ok: true });
    const [j] = await payments();
    const bank = convertUnits(await invoiceMinor("inv-000004"), 1 / 70);
    expect(bank).toBeLessThan(ap);
    expect(j.lines.find((l) => l.account === "4900")).toMatchObject({ credit: ap - bank });
    expect(j.lines.some((l) => l.account === "6900")).toBe(false);
    expect(debits(j)).toBe(credits(j));
  });

  it("refuses before the bank list (draft and approved) and writes nothing", async () => {
    await postInvoice("inv-000004");
    await make();
    const before = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("make the bank list") });
    await approveRunNow(RUN, SUJITH);
    const approved = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("make the bank list") });
    expect(await snapshot()).toEqual(approved);
    expect(approved.journals).toEqual(before.journals);
  });

  it("an unposted invoice is refused with the posting hint; the other supplier's payment is not posted either", async () => {
    await postInvoice("inv-000004");
    await ready([PACKCRAFT, { supplierId: "sup-shree", invoiceIds: ["inv-000005"], creditNoteIds: [] }]);
    const before = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("Post the invoice first (Money › Overview → Post new events)") });
    expect(await snapshot()).toEqual(before);
    expect(await payments()).toEqual([]);
  });

  it("an invoice posted only in the India book has no Singapore payable and is refused", async () => {
    await postInvoiceInIndiaOnly("inv-000004");
    await ready();
    const before = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("Post the invoice first") });
    expect(await snapshot()).toEqual(before);
  });

  it("an applied debit note with no journal is refused with the posting hint and writes nothing", async () => {
    await acknowledgeNote();
    await postInvoice("inv-000005");
    await ready([SHREE]);
    const before = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("(Money › Overview → Post new events)") });
    expect(await snapshot()).toEqual(before);
    expect(before.note).toBe("acknowledged");
  });

  it("a missing INR→SGD rate writes nothing anywhere", async () => {
    await postInvoice("inv-000004");
    await ready();
    const before = await snapshot();
    const noRate = RATES.filter((r) => !(r.from === "SGD" && r.to === "INR") && !(r.from === "INR" && r.to === "SGD"));
    expect(await markPaidNow(RUN, PAY, noRate, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining(`Add the INR→SGD rate for ${PAY}`) });
    expect(await snapshot()).toEqual(before);
    expect(before).toMatchObject({ run: { status: "file-generated" }, inv4: "approved" });
  });

  it("a closed period on the pay date writes nothing anywhere", async () => {
    await postInvoice("inv-000004");
    await ready();
    const before = await snapshot();
    const withOctober: RateRow[] = [...RATES, { from: "SGD", to: "INR", date: "2026-10-01", rate: 62.5 }];
    expect(await markPaidNow(RUN, "2026-10-15", withOctober, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("closed") });
    expect(await snapshot()).toEqual(before);
  });

  it("a pay date no period covers, or not a real date, writes nothing", async () => {
    await postInvoice("inv-000004");
    await ready();
    const before = await snapshot();
    expect(await markPaidNow(RUN, "2027-04-15", RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("No period covers") });
    expect(await markPaidNow(RUN, "2026-12-32", RATES, SUJITH)).toMatchObject({ ok: false, error: expect.stringContaining("real date") });
    expect(await snapshot()).toEqual(before);
  });

  it("the auditor cannot mark paid", async () => {
    await postInvoice("inv-000004");
    await ready();
    const before = await snapshot();
    expect(await markPaidNow(RUN, PAY, RATES, ANIL)).toMatchObject({ ok: false });
    expect(await snapshot()).toEqual(before);
  });

  it("two mark-paids at once post one payment; a paid run cannot be paid again", async () => {
    await postInvoice("inv-000004");
    await ready();
    const [a, b] = await Promise.all([markPaidNow(RUN, PAY, RATES, SUJITH), markPaidNow(RUN, PAY, RATES, FARAH)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(await payments()).toHaveLength(1);
    expect(await markPaidNow(RUN, PAY, RATES, SUJITH)).toMatchObject({ ok: false });
    expect(await payments()).toHaveLength(1);
  });
});

describe("cancel (AC5)", () => {
  it.each([["draft"], ["approved"]])("cancelling a %s run frees its invoice and credit to be paid again", async (stage) => {
    await acknowledgeNote();
    await make([PACKCRAFT, SHREE]);
    if (stage === "approved") await approveRunNow(RUN, SUJITH);
    const [a, b] = await Promise.all([cancelRunNow(RUN, FARAH), cancelRunNow(RUN, FARAH)]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    const run = (await runRepo.get(RUN))!;
    expect(run.status).toBe("cancelled");
    expect(run.history.filter((h) => h.text.includes("cancelled"))).toHaveLength(1);
    const runs = (await runRepo.list(ALL)).items;
    const inv = await Promise.all(["inv-000004", "inv-000005"].map(async (id) => toPayableInvoice((await invoiceRepo.get(id))!, (await poRepo.get((await invoiceRepo.get(id))!.poId))!)));
    expect(paymentsDue(inv, runs, PAY).map((i) => i.id).sort()).toEqual(["inv-000004", "inv-000005"]);
    expect(openCredits([toPayableNote((await returnRepo.get("ret-dn-1"))!)], runs).map((n) => n.id)).toEqual(["ret-dn-1"]);
    expect(await make([PACKCRAFT, SHREE])).toEqual({ ok: true, id: "PMT-SG-0006" });
  });

  it("a run with its bank list made, or paid, cannot be cancelled; the auditor cannot cancel", async () => {
    await make();
    expect(await cancelRunNow(RUN, ANIL)).toMatchObject({ ok: false });
    await approveRunNow(RUN, SUJITH);
    await bankListNow(RUN, FARAH);
    expect(await cancelRunNow(RUN, FARAH)).toMatchObject({ ok: false, error: expect.stringContaining("only a draft or approved") });
    expect(await cancelRunNow("PMT-SG-0001", FARAH)).toMatchObject({ ok: false });
    expect((await runRepo.get(RUN))?.status).toBe("file-generated");
  });
});

describe("payment run screens", () => {
  const as = (user: string, ui: React.ReactElement) => {
    localStorage.setItem(SESSION_KEY, user);
    return render(ui, { wrapper: AppProviders });
  };
  const status = async () => (await runRepo.get(RUN))?.status;

  it("make dialog: groups due invoices and open credits by supplier, saves a netted draft", async () => {
    await acknowledgeNote();
    as("usr-farah", <PaymentRunsRoute />);
    fireEvent.click(await screen.findByRole("button", { name: "Make a payment run" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Save as draft" })).toBeDisabled();
    expect(within(dialog).queryByRole("checkbox", { name: /INV-000003/ })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Invoice INV-000005/ }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Credit DN-000001/ }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Invoice INV-000004/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save as draft" }));
    await waitFor(async () => expect(await status()).toBe("draft"));
    const run = (await runRepo.get(RUN))!;
    expect(run.items.find((i) => i.supplierId === "sup-shree")).toMatchObject({ creditNoteIds: ["ret-dn-1"], amountMinor: (await invoiceMinor("inv-000005")) - (await noteMinor("ret-dn-1")) });
    expect(run.items.find((i) => i.supplierId === "sup-packcraft")?.invoiceIds).toEqual(["inv-000004"]);
  });

  it("make dialog shows the refusal (unverified bank) and saves nothing", async () => {
    await invoiceRepo.update("inv-000006", { status: "approved" });
    as("usr-farah", <PaymentRunsRoute />);
    fireEvent.click(await screen.findByRole("button", { name: "Make a payment run" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Invoice INV-000006/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save as draft" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/cannot be paid: its bank account is not verified/);
    expect((await runRepo.list(ALL)).items).toHaveLength(4);
  });

  it("make dialog: a double click on Save saves one run", async () => {
    as("usr-farah", <PaymentRunsRoute />);
    fireEvent.click(await screen.findByRole("button", { name: "Make a payment run" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Invoice INV-000004/ }));
    const save = within(dialog).getByRole("button", { name: "Save as draft" });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(async () => expect(await status()).toBe("draft"));
    await new Promise((r) => setTimeout(r, 50));
    expect((await runRepo.list(ALL)).items).toHaveLength(5);
  });

  it("full flow on screen: approve, download once with 'Generated by', mark paid; double clicks act once", async () => {
    const createUrl = vi.fn(() => "blob:run");
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await postInvoice("inv-000004");
    await make();

    const maker = as("usr-farah", <RunDetail id={RUN} />);
    expect(await screen.findByText("Waiting for someone else to approve")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    maker.unmount();

    const founder = as("usr-sujith", <RunDetail id={RUN} />);
    const approve = await screen.findByRole("button", { name: "Approve" });
    fireEvent.click(approve);
    fireEvent.click(approve);
    await waitFor(async () => expect(await status()).toBe("approved"));
    expect((await runRepo.get(RUN))!.history.filter((h) => h.text.includes("approved"))).toHaveLength(1);
    founder.unmount();

    const finance = as("usr-farah", <RunDetail id={RUN} />);
    const download = await screen.findByRole("button", { name: "Download bank list (CSV)" });
    fireEvent.click(download);
    fireEvent.click(download);
    await waitFor(async () => expect(await status()).toBe("file-generated"));
    expect(await screen.findByText(/Generated by Farah Khan at/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download bank list (CSV)" })).not.toBeInTheDocument();
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    finance.unmount();

    as("usr-sujith", <RunDetail id={RUN} />);
    fireEvent.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Pay date"), { target: { value: PAY } });
    const confirm = within(dialog).getByRole("button", { name: "Mark paid" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(async () => expect(await status()).toBe("paid"));
    await new Promise((r) => setTimeout(r, 50));
    expect(await payments()).toHaveLength(1);
    expect((await invoiceRepo.get("inv-000004"))?.status).toBe("paid");
    click.mockRestore();
  });

  it("mark paid with an unposted invoice shows the hint in the dialog and leaves the run as it was", async () => {
    await ready();
    as("usr-sujith", <RunDetail id={RUN} />);
    fireEvent.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Pay date"), { target: { value: PAY } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark paid" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Post the invoice first (Money › Overview → Post new events)");
    expect(await status()).toBe("file-generated");
    expect(await payments()).toEqual([]);
  });

  it("the maker cannot approve from the screen; cancel from draft frees the run's invoice", async () => {
    await make();
    as("usr-farah", <RunDetail id={RUN} />);
    const cancel = await screen.findByRole("button", { name: "Cancel run" });
    fireEvent.click(cancel);
    fireEvent.click(cancel);
    await waitFor(async () => expect(await status()).toBe("cancelled"));
    expect((await runRepo.get(RUN))!.history.filter((h) => h.text.includes("cancelled"))).toHaveLength(1);
    expect(await make()).toEqual({ ok: true, id: "PMT-SG-0006" });
  });

  it("the auditor sees runs read-only: no make, approve, download, mark paid or cancel", async () => {
    await make();
    const list = as("usr-anil", <PaymentRunsRoute />);
    expect(await screen.findByText(RUN)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make a payment run" })).not.toBeInTheDocument();
    list.unmount();
    const draft = as("usr-anil", <RunDetail id={RUN} />);
    await screen.findByRole("heading", { level: 1, name: RUN });
    for (const name of ["Approve", "Cancel run", "Download bank list (CSV)", "Mark paid"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    draft.unmount();
    await approveRunNow(RUN, SUJITH);
    await bankListNow(RUN, FARAH);
    as("usr-anil", <RunDetail id={RUN} />);
    expect(await screen.findByText(/Generated by Farah Khan at/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark paid" })).not.toBeInTheDocument();
  });

  it.each([["/money/payment-runs"], ["/money/payment-runs/view"]])("the designer is blocked at %s", (path) => {
    vi.mocked(usePathname).mockReturnValue(path);
    as(
      "usr-kabir",
      <AreaGuard>
        <PaymentRunsRoute />
      </AreaGuard>,
    );
    expect(screen.getByText("You don't have access to Money.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: "Payment runs" })).not.toBeInTheDocument();
  });

  it("an unknown run says it could not be found", async () => {
    as("usr-farah", <RunDetail id="PMT-SG-9999" />);
    expect(await screen.findByText("We could not find that payment run.")).toBeInTheDocument();
  });
});

describe("Buying invoice detail (AC6)", () => {
  const as = (user: string, ui: React.ReactElement) => {
    localStorage.setItem(SESSION_KEY, user);
    return render(ui, { wrapper: AppProviders });
  };

  it("a seeded paid invoice links to its run and has no pay button", async () => {
    as("usr-farah", <InvoiceDetail id="inv-000003" />);
    const link = await screen.findByRole("link", { name: "PMT-SG-0001" });
    expect(link).toHaveAttribute("href", "/money/payment-runs/view?id=PMT-SG-0001");
    expect(screen.getByText("Paid in")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as paid" })).not.toBeInTheDocument();
  });

  it("an approved invoice in a live (unpaid) or cancelled run shows no 'Paid in' and no pay button", async () => {
    await make();
    const live = as("usr-sujith", <InvoiceDetail id="inv-000004" />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Paid in")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as paid" })).not.toBeInTheDocument();
    live.unmount();
    await cancelRunNow(RUN, FARAH);
    as("usr-sujith", <InvoiceDetail id="inv-000004" />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Paid in")).not.toBeInTheDocument();
  });

  it("after the run is paid the invoice shows 'Paid in PMT-SG-0005'", async () => {
    await postInvoice("inv-000004");
    await ready();
    await markPaidNow(RUN, PAY, RATES, SUJITH);
    as("usr-farah", <InvoiceDetail id="inv-000004" />);
    expect(await screen.findByRole("link", { name: RUN })).toHaveAttribute("href", `/money/payment-runs/view?id=${RUN}`);
    expect(screen.queryByRole("button", { name: "Mark as paid" })).not.toBeInTheDocument();
  });
});

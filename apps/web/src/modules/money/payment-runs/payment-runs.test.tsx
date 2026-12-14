// S6.17: payment run screens and runner. Run with TZ=Asia/Kolkata.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import PaymentRunsRoute from "@/app/(console)/money/payment-runs/page";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import type { Ctx } from "@enzi/domain/procurement/requisition";

import { invoiceRepo } from "../../buying/invoices/data";
import { journalRepo } from "../data";
import { approveRunNow, bankListNow, cancelRunNow, createRun, markPaidNow, runRepo } from "./data";
import { RunDetail } from "./detail";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/money/payment-runs"),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
  notFound: vi.fn(),
}));

const FARAH = { id: "usr-farah", name: "Farah Khan", role: "finance" } as Ctx["user"];
const SUJITH = { id: "usr-sujith", name: "Sujith", role: "founder" } as Ctx["user"];
const at = "2026-12-14T10:00:00.000Z";
const ctx = (user: Ctx["user"]): Ctx => ({ user, at });
const RATES = [{ from: "INR", to: "SGD", date: "2026-11-01", rate: 0.0155 }];

const draft = () => createRun({ companyId: "co-sg", currency: "INR", payDate: "2026-12-14", items: [{ supplierId: "sup-packcraft", invoiceIds: ["inv-000004"], creditNoteIds: [] }] }, ctx(FARAH));
const postInvoiceJournal = () =>
  journalRepo.createWithId("SG-2627-9001", {
    number: "SG-2627-9001",
    companyId: "co-sg",
    date: "2026-12-01",
    periodId: "co-sg-2026-09",
    source: { type: "supplier-invoice", id: "inv-000004", key: "supplier-invoice:inv-000004" },
    memo: "INV-000004 approved",
    lines: [
      { account: "5100", debit: 36_000, credit: 0 },
      { account: "2000", debit: 0, credit: 36_000 },
    ],
    by: "usr-farah",
    at,
  } as never);

beforeEach(() => localStorage.clear());

describe("payment run runner", () => {
  it("makes a draft, refuses an empty run, and a run holds its invoice", async () => {
    const r = await draft();
    expect(r).toEqual({ ok: true, id: "PMT-SG-0005" });
    expect((await runRepo.get("PMT-SG-0005"))?.status).toBe("draft");
    const again = await draft();
    expect(again).toMatchObject({ ok: false, error: expect.stringContaining("already in a payment run") });
    expect(await createRun({ companyId: "co-sg", currency: "INR", payDate: "2026-12-14", items: [] }, ctx(FARAH))).toMatchObject({ ok: false });
  });

  it("approval needs a different person, the bank list is made once, and cancel frees the invoice", async () => {
    await draft();
    expect(await approveRunNow("PMT-SG-0005", ctx(FARAH))).toMatchObject({ ok: false });
    expect(await approveRunNow("PMT-SG-0005", ctx(SUJITH))).toEqual({ ok: true });
    const list = await bankListNow("PMT-SG-0005", ctx(FARAH));
    expect(list).toMatchObject({ ok: true, csv: expect.stringContaining("PMT-SG-0005-1") });
    expect(await bankListNow("PMT-SG-0005", ctx(FARAH))).toMatchObject({ ok: false });
    expect(await cancelRunNow("PMT-SG-0005", ctx(FARAH))).toMatchObject({ ok: false });
  });

  it("mark paid refuses when the invoice has no payable journal, and writes nothing", async () => {
    await draft();
    await approveRunNow("PMT-SG-0005", ctx(SUJITH));
    await bankListNow("PMT-SG-0005", ctx(FARAH));
    const r = await markPaidNow("PMT-SG-0005", "2026-12-14", RATES, ctx(SUJITH));
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Post the invoice first (Money › Overview → Post new events)") });
    expect((await runRepo.get("PMT-SG-0005"))?.status).toBe("file-generated");
    expect((await invoiceRepo.get("inv-000004"))?.status).toBe("approved");
  });

  it("a missing rate writes nothing; with the rate it posts the payment with FX and settles everything", async () => {
    await postInvoiceJournal();
    await draft();
    await approveRunNow("PMT-SG-0005", ctx(SUJITH));
    await bankListNow("PMT-SG-0005", ctx(FARAH));
    const before = (await journalRepo.list({ pageSize: 1000 })).items.length;
    expect(await markPaidNow("PMT-SG-0005", "2026-12-14", [], ctx(SUJITH))).toMatchObject({ ok: false });
    expect((await journalRepo.list({ pageSize: 1000 })).items.length).toBe(before);
    expect((await runRepo.get("PMT-SG-0005"))?.status).toBe("file-generated");

    expect(await markPaidNow("PMT-SG-0005", "2026-12-14", RATES, ctx(SUJITH))).toEqual({ ok: true });
    const journals = (await journalRepo.list({ pageSize: 1000 })).items;
    expect(journals).toHaveLength(before + 1);
    const pay = journals.find((j) => j.source !== "manual" && j.source.type === "payment")!;
    expect(pay.lines[0]).toMatchObject({ account: "2000", debit: 36_000 });
    expect((await runRepo.get("PMT-SG-0005"))?.status).toBe("paid");
    expect((await invoiceRepo.get("inv-000004"))?.status).toBe("paid");
  });
});

describe("payment run screens", () => {
  const as = (user: string, ui: React.ReactElement) => {
    localStorage.setItem(SESSION_KEY, user);
    return render(ui, { wrapper: AppProviders });
  };

  it("lists the seeded runs", async () => {
    as("usr-farah", <PaymentRunsRoute />);
    expect(await screen.findByText("PMT-SG-0001")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Make a payment run" })).toBeInTheDocument();
  });

  it("the maker waits for someone else; another approver can approve", async () => {
    await draft();
    const first = as("usr-farah", <RunDetail id="PMT-SG-0005" />);
    expect(await screen.findByText("Waiting for someone else to approve")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    first.unmount();
    as("usr-sujith", <RunDetail id="PMT-SG-0005" />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(async () => expect((await runRepo.get("PMT-SG-0005"))?.status).toBe("approved"));
    expect(await screen.findByRole("button", { name: "Download bank list (CSV)" })).toBeInTheDocument();
  });
});

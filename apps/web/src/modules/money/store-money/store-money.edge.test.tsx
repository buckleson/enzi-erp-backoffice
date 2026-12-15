// S6.20 edges: day close, bank deposits, settlement import and posting, the seeded STL-000001, roles on the screens (plan S6.20 AC 1-5, ADR-061).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { usePathname } from "next/navigation";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { AreaGuard } from "@/src/shell/area-guard";

import { sourceKey, findBySource, type Journal } from "@enzi/domain/finance/journal";
import { postTillClose } from "@enzi/domain/finance/post-selling";
import { demoRow, demoSettlementCsv, matchRows, parseSettlementCsv } from "@enzi/domain/finance/settlement";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { orderRepo } from "../../selling/orders/data";
import { sessionRepo, type SessionRow } from "../../selling/till/data";
import { journalRepo, postJournals } from "../data";
import { DayClose } from "./day-close";
import { dayClose, depositRepo, importSettlement, postSettlement, recordDeposit, rowPosted, settlementRepo } from "./data";
import { Settlements } from "./settlements";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/money/store-money"), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

type Role = Ctx["user"]["role"];
const ctxOf = (id: string, role: Role): Ctx => ({ user: { id, name: id, role }, at: "2026-12-14T10:00:00.000Z" });
const finance = ctxOf("usr-farah", "finance");
const founder = ctxOf("usr-sujith", "founder");
const auditor = ctxOf("usr-anil", "auditor");
const designer = ctxOf("usr-kabir", "designer");
const ALL = { pageSize: 10_000 };
const H = "ref,gross,fee,feeGst,net,payoutOn";
const ON = "2026-12-14";

const journals = async (): Promise<Journal[]> => (await journalRepo.list(ALL)).items;
const ofType = (all: readonly Journal[], type: string) => all.filter((j) => j.source !== "manual" && j.source.type === type);
const deposits = async () => (await depositRepo.list(ALL)).items;
const settlements = async () => (await settlementRepo.list(ALL)).items;
const sessions = async () => (await sessionRepo.list(ALL)).items;
const csvOf = (...rows: [ref: string, gross: number, payoutOn?: string][]) =>
  [H, ...rows.map(([ref, gross, on = "2026-12-12"]) => { const r = demoRow(ref, gross, on); return [r.ref, r.gross, r.fee, r.feeGst, r.net, r.payoutOn].join(","); })].join("\n");

async function postClose(id: string) {
  const made = postTillClose((await sessionRepo.get(id))!);
  if (!made || "refusal" in made) throw new Error(`no till-close draft for ${id}`);
  const res = await postJournals([made.draft], finance);
  if (!res.ok) throw new Error(res.refusals.map((r) => r.error).join(" "));
}

beforeEach(() => localStorage.clear());

describe("dayClose (AC 1)", () => {
  it("lists only closed sessions, newest day first, with difference, reason and the unposted state", async () => {
    const rows = dayClose(await sessions(), [], []);
    expect(rows.map((r) => r.session.id)).not.toContain("ses-seed-14");
    expect(rows).toHaveLength(13);
    expect(rows.map((r) => r.day)).toEqual([...rows.map((r) => r.day)].sort().reverse());
    const short = rows.find((r) => r.session.id === "ses-seed-13")!;
    expect(short).toMatchObject({ day: "2026-12-10", posted: false, inTransit: false, difference: { cash: -200, card: 0, upi: 0 }, cash: -20000 });
    expect(short.session.differenceReason).toBe("Change given twice");
    expect(rows.every((r) => !r.posted && !r.inTransit && r.deposit === undefined)).toBe(true);
  });

  it("puts a session closed just after local midnight on the next Kolkata day", async () => {
    const base = (await sessionRepo.get("ses-seed-05"))!;
    const late: SessionRow = { ...base, id: "ses-late", closedAt: "2026-12-10T18:45:00.000Z" }; // 00:15 IST on the 11th
    const early: SessionRow = { ...base, id: "ses-early", closedAt: "2026-12-10T18:15:00.000Z" }; // 23:45 IST on the 10th
    const [a, b] = dayClose([late, early], [], []);
    expect([a!.day, b!.day]).toEqual(["2026-12-11", "2026-12-10"]);
  });

  it("a posted close with cash only at the float is posted but not in transit", async () => {
    const close = { source: { type: "till-close", id: "ses-seed-07", key: sourceKey("till-close", "ses-seed-07") } } as unknown as Journal;
    const row = dayClose(await sessions(), [close], []).find((r) => r.session.id === "ses-seed-07")!;
    expect(row).toMatchObject({ posted: true, inTransit: false, cash: 0 });
  });

  it("a session in a deposit is no longer in transit, and its cash above the float is unchanged", async () => {
    await postClose("ses-seed-05");
    expect(await recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, finance)).toMatchObject({ ok: true });
    const row = dayClose(await sessions(), await journals(), await deposits()).find((r) => r.session.id === "ses-seed-05")!;
    expect(row).toMatchObject({ posted: true, inTransit: false, deposit: "DEP-000001", cash: 1039700 });
    expect((await sessionRepo.get("ses-seed-05"))!.float).toBe(2000);
  });
});

describe("recordDeposit (AC 1)", () => {
  it("posts 1100 debit / 1110 credit for counted cash minus float, keyed deposit:DEP-000001, dated the deposit day", async () => {
    await postClose("ses-seed-05");
    const res = await recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, finance);
    expect(res).toMatchObject({ ok: true, deposit: { id: "DEP-000001", storeId: "loc-store-khan", sessionIds: ["ses-seed-05"], amount: 10397, on: ON, by: "usr-farah" } });
    const j = findBySource(await journals(), sourceKey("deposit", "DEP-000001"))!;
    expect(j).toMatchObject({ companyId: "co-in", date: ON });
    expect(j.lines).toEqual([{ account: "1100", debit: 1039700, credit: 0 }, { account: "1110", debit: 0, credit: 1039700 }]);
  });

  it("deposits two sessions of one store in one record and one journal, and numbers the next DEP-000002", async () => {
    await postClose("ses-seed-05");
    await postClose("ses-seed-06");
    await postClose("ses-seed-08");
    expect(await recordDeposit({ sessionIds: ["ses-seed-05", "ses-seed-06"], on: ON }, founder)).toMatchObject({ ok: true, deposit: { amount: 10397 + 14596 } });
    expect(await recordDeposit({ sessionIds: ["ses-seed-08"], on: ON }, finance)).toMatchObject({ ok: true, deposit: { id: "DEP-000002", storeId: "loc-store-indira" } });
    expect(ofType(await journals(), "deposit")).toHaveLength(2);
  });

  it("refuses a session already in a deposit even when combined with a fresh one, writing nothing", async () => {
    await postClose("ses-seed-05");
    await postClose("ses-seed-06");
    await recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, finance);
    expect(await recordDeposit({ sessionIds: ["ses-seed-06", "ses-seed-05"], on: ON }, finance)).toMatchObject({ ok: false, error: "ses-seed-05 is already in deposit DEP-000001." });
    expect(await deposits()).toHaveLength(1);
    expect(ofType(await journals(), "deposit")).toHaveLength(1);
  });

  it("does not count a session twice when its id is chosen twice", async () => {
    await postClose("ses-seed-05");
    const res = await recordDeposit({ sessionIds: ["ses-seed-05", "ses-seed-05"], on: ON }, finance);
    if (res.ok) expect(res.deposit.amount).toBe(10397);
    const dep = ofType(await journals(), "deposit");
    expect(dep.every((j) => j.lines.every((l) => l.debit + l.credit === 1039700))).toBe(true);
  });

  it("refuses no sessions, an unknown session, a session without a posted close and an open session", async () => {
    expect(await recordDeposit({ sessionIds: [], on: ON }, finance)).toMatchObject({ ok: false, error: "Choose at least one session." });
    expect(await recordDeposit({ sessionIds: ["ses-nope"], on: ON }, finance)).toMatchObject({ ok: false, error: "A chosen session does not exist." });
    expect(await recordDeposit({ sessionIds: ["ses-seed-06"], on: ON }, finance)).toMatchObject({ ok: false, error: "ses-seed-06 has no posted till close yet." });
    expect(await recordDeposit({ sessionIds: ["ses-seed-14"], on: ON }, finance)).toMatchObject({ ok: false });
    expect(await deposits()).toHaveLength(0);
    expect(await journals()).toHaveLength(0);
  });

  it("refuses mixed stores whichever comes first", async () => {
    await postClose("ses-seed-05");
    await postClose("ses-seed-08");
    expect(await recordDeposit({ sessionIds: ["ses-seed-08", "ses-seed-05"], on: ON }, finance)).toMatchObject({ ok: false, error: "A deposit covers one store." });
    expect(await deposits()).toHaveLength(0);
  });

  it("three clicks at once make one deposit and one journal", async () => {
    await postClose("ses-seed-05");
    const out = await Promise.all([1, 2, 3].map(() => recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, finance)));
    expect(out.filter((r) => r.ok)).toHaveLength(1);
    expect(await deposits()).toHaveLength(1);
    expect(ofType(await journals(), "deposit")).toHaveLength(1);
  });

  it("a deposit dated in a closed period keeps nothing and the session stays in transit; a later good date gets DEP-000001", async () => {
    await postClose("ses-seed-05");
    const before = (await journals()).length;
    expect(await recordDeposit({ sessionIds: ["ses-seed-05"], on: "2026-09-30" }, finance)).toMatchObject({ ok: false });
    expect(await deposits()).toHaveLength(0);
    expect(await journals()).toHaveLength(before);
    expect(dayClose(await sessions(), await journals(), await deposits()).find((r) => r.session.id === "ses-seed-05")).toMatchObject({ inTransit: true });
    expect(await recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, finance)).toMatchObject({ ok: true, deposit: { id: "DEP-000001" } });
  });

  it.each([["auditor", auditor], ["designer", designer]] as const)("refuses the %s and writes nothing", async (_, who) => {
    await postClose("ses-seed-05");
    expect(await recordDeposit({ sessionIds: ["ses-seed-05"], on: ON }, who)).toMatchObject({ ok: false, error: expect.stringContaining("finance or the founder") });
    expect(await deposits()).toHaveLength(0);
    expect(ofType(await journals(), "deposit")).toHaveLength(0);
  });
});

describe("importSettlement (AC 2, 3)", () => {
  it("stores STL-000002, posts each matched row 1100 net / 6100 fee / 1400 GST against the clearing gross, keeps unmatched rows as exceptions", async () => {
    await postClose("ses-seed-04");
    const csv = csvOf(["DEMO-PAY-100233", 4598], ["ses-seed-04", 4499], ["DEMO-PAY-100234", 1], ["DEMO-PAY-NOPE", 10]);
    const res = await importSettlement({ text: csv, fileName: "g.csv" }, finance);
    expect(res).toMatchObject({ ok: true, posted: 2, settlement: { id: "STL-000002", importedBy: "usr-farah", importedAt: finance.at, fileName: "g.csv" } });
    if (!res.ok) return;
    expect(res.settlement.rows.map((r) => (r.status === "matched" ? r.clearing : r.reason))).toEqual([
      "1140",
      "1130",
      expect.stringContaining("differs"),
      "No order or till session has this ref.",
    ]);
    const all = await journals();
    const web = findBySource(all, sourceKey("settlement", "DEMO-PAY-100233"))!;
    const r = demoRow("DEMO-PAY-100233", 4598, "2026-12-12");
    expect(web).toMatchObject({ companyId: "co-in", date: "2026-12-12" });
    expect(web.lines).toEqual([
      { account: "1100", debit: Math.round(r.net * 100), credit: 0 },
      { account: "6100", debit: Math.round(r.fee * 100), credit: 0 },
      { account: "1400", debit: Math.round(r.feeGst * 100), credit: 0 },
      { account: "1140", debit: 0, credit: 459800 },
    ]);
    expect(findBySource(all, sourceKey("settlement", "ses-seed-04"))!.lines.at(-1)).toEqual({ account: "1130", debit: 0, credit: 449900 });
    expect(rowPosted(all, "DEMO-PAY-100234")).toBe(false);
    expect(rowPosted(all, "DEMO-PAY-NOPE")).toBe(false);
  });

  it("a file with only unmatched rows is stored with nothing posted", async () => {
    const res = await importSettlement({ text: csvOf(["DEMO-PAY-999001", 1499]) }, finance);
    expect(res).toMatchObject({ ok: true, posted: 0, settlement: { id: "STL-000002" } });
    expect(await journals()).toHaveLength(0);
  });

  it("a till session ref that is still open, or not yet counted, is an exception, not a refusal", async () => {
    const res = await importSettlement({ text: csvOf(["ses-seed-14", 100], ["DEMO-PAY-100233", 4598]) }, finance);
    expect(res).toMatchObject({ ok: true, posted: 1 });
    expect(res.ok && res.settlement.rows[0]).toMatchObject({ status: "unmatched", reason: "The till session is not closed." });
  });

  it("a till session with no card or UPI does not block the rest of the file", async () => {
    const res = await importSettlement({ text: csvOf(["ses-seed-09", 0], ["DEMO-PAY-100233", 4598]) }, finance);
    expect(res.ok ? "ok" : res.error).toBe("ok");
    expect(rowPosted(await journals(), "DEMO-PAY-100233")).toBe(true);
  });

  it("refs settled by the seeded STL-000001 (even before it is posted) are already settled; its unmatched ref is still unknown", async () => {
    const res = await importSettlement({ text: csvOf(["DEMO-PAY-100230", 5098], ["DEMO-PAY-999001", 1499]) }, finance);
    expect(res.ok && res.settlement.rows.map((r) => r.status === "unmatched" && r.reason)).toEqual(["This ref is already settled.", "No order or till session has this ref."]);
    expect(await journals()).toHaveLength(0);
  });

  it("two imports of the same file at once: one posts, the other matches nothing and posts nothing", async () => {
    const csv = csvOf(["DEMO-PAY-100233", 4598], ["DEMO-PAY-100234", 3799]);
    const out = await Promise.all([importSettlement({ text: csv }, finance), importSettlement({ text: csv }, finance)]);
    expect(out.map((r) => r.ok && r.posted).sort()).toEqual([0, 2]);
    expect((await settlements()).map((s) => s.id).sort()).toEqual(["STL-000001", "STL-000002", "STL-000003"]);
    expect(ofType(await journals(), "settlement")).toHaveLength(2);
  });

  it("a matched row in a closed period refuses the whole file: no STL record, no journal, and the refs stay matchable", async () => {
    const csv = [csvOf(["DEMO-PAY-100233", 4598]), csvOf(["DEMO-PAY-100234", 3799, "2026-09-30"]).split("\n")[1]].join("\n");
    expect(await importSettlement({ text: csv }, finance)).toMatchObject({ ok: false });
    expect(await settlements()).toHaveLength(1);
    expect(await journals()).toHaveLength(0);
    const again = await importSettlement({ text: csvOf(["DEMO-PAY-100233", 4598], ["DEMO-PAY-100234", 3799]) }, finance);
    expect(again).toMatchObject({ ok: true, posted: 2, settlement: { id: "STL-000002" } });
  });

  it.each([
    ["an empty file", ""],
    ["a header only", `${H}\r\n`],
    ["an impossible date", `${H}\nDEMO-PAY-100233,4598,91.96,16.55,4489.49,2026-02-30`],
    ["a wrong sum", `${H}\nDEMO-PAY-100233,4598,91.96,16.55,4489.50,2026-12-12`],
  ])("refuses %s and writes nothing", async (_, text) => {
    expect(await importSettlement({ text }, finance)).toMatchObject({ ok: false });
    expect(await settlements()).toHaveLength(1);
    expect(await journals()).toHaveLength(0);
  });

  it.each([["auditor", auditor], ["designer", designer]] as const)("refuses the %s", async (_, who) => {
    expect(await importSettlement({ text: csvOf(["DEMO-PAY-100233", 4598]) }, who)).toMatchObject({ ok: false, error: expect.stringContaining("finance or the founder") });
    expect(await settlements()).toHaveLength(1);
  });

  it("the founder can import", async () => {
    expect(await importSettlement({ text: csvOf(["DEMO-PAY-100233", 4598]) }, founder)).toMatchObject({ ok: true, posted: 1 });
  });
});

describe("demo file on the seeded orders (AC 4)", () => {
  it("covers every paid web order not yet settled, fee 2 %, GST 18 % of fee, exact paise, and all of it matches", async () => {
    const orders = (await orderRepo.list(ALL)).items;
    const csv = demoSettlementCsv(orders, ON, new Set(["DEMO-PAY-100230", "DEMO-PAY-100231", "DEMO-PAY-100232"]));
    const parsed = parseSettlementCsv(csv);
    if (!parsed.ok) throw new Error(parsed.error);
    const paid = orders.filter((o) => o.payment.amount > 0 && !["DEMO-PAY-100230", "DEMO-PAY-100231", "DEMO-PAY-100232"].includes(o.payment.gatewayRef));
    expect(parsed.rows.map((r) => r.ref)).toEqual(paid.map((o) => o.payment.gatewayRef));
    for (const r of parsed.rows) {
      const g = Math.round(r.gross * 100);
      const fee = Math.floor((g * 2 + 50) / 100);
      const gst = Math.floor((fee * 18 + 50) / 100);
      expect([Math.round(r.fee * 100), Math.round(r.feeGst * 100), Math.round(r.net * 100)]).toEqual([fee, gst, g - fee - gst]);
    }
    const res = await importSettlement({ text: csv }, finance);
    expect(res).toMatchObject({ ok: true, posted: parsed.rows.length });
  });
});

describe("seeded STL-000001 (AC 5)", () => {
  it("is valid: three matched 1140 rows and DEMO-PAY-999001 unmatched, every row a demo row that sums to the gross", async () => {
    const [stl, ...rest] = await settlements();
    expect(rest).toHaveLength(0);
    expect(stl).toMatchObject({ id: "STL-000001" });
    expect(stl!.rows.map((r) => [r.ref, r.status === "matched" ? r.clearing : "unmatched"])).toEqual([
      ["DEMO-PAY-100230", "1140"],
      ["DEMO-PAY-100231", "1140"],
      ["DEMO-PAY-100232", "1140"],
      ["DEMO-PAY-999001", "unmatched"],
    ]);
    for (const r of stl!.rows) expect({ ref: r.ref, gross: r.gross, fee: r.fee, feeGst: r.feeGst, net: r.net, payoutOn: r.payoutOn }).toEqual(demoRow(r.ref, r.gross, r.payoutOn));
  });

  it("the matcher on the seeded orders and sessions reproduces the statuses and the reason", async () => {
    const [stl] = await settlements();
    const again = matchRows(stl!.rows, { orders: (await orderRepo.list(ALL)).items, tillSessions: await sessions() });
    expect(again).toEqual(stl!.rows);
  });

  it("Post matched rows twice at once posts three journals once, none for the unmatched row", async () => {
    const [stl] = await settlements();
    const out = await Promise.all([postSettlement(stl!, finance), postSettlement(stl!, finance)]);
    expect(out.map((r) => r.ok && r.posted).sort()).toEqual([0, 3]);
    const all = await journals();
    expect(ofType(all, "settlement")).toHaveLength(3);
    expect(rowPosted(all, "DEMO-PAY-999001")).toBe(false);
  });

  it.each([["auditor", auditor], ["designer", designer]] as const)("the %s cannot post it", async (_, who) => {
    const [stl] = await settlements();
    expect(await postSettlement(stl!, who)).toMatchObject({ ok: false });
    expect(await journals()).toHaveLength(0);
  });
});

describe("screens by role (AC 1, 3, 5)", () => {
  const as = (user: string, ui: React.ReactNode) => {
    localStorage.setItem(SESSION_KEY, user);
    return render(<AppProviders>{ui}</AppProviders>);
  };

  it("the auditor reads both sections but gets no action", async () => {
    as("usr-anil", <><DayClose /><Settlements /></>);
    expect(await screen.findByText("ses-seed-05")).toBeInTheDocument();
    expect(await screen.findByText("STL-000001")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record bank deposit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load demo settlement file" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post matched rows" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Settlement file (CSV)")).not.toBeInTheDocument();
  });

  it("the designer is blocked at /money/store-money", () => {
    vi.mocked(usePathname).mockReturnValue("/money/store-money");
    as("usr-kabir", <AreaGuard><DayClose /></AreaGuard>);
    expect(screen.getByText("You don't have access to Money.")).toBeInTheDocument();
    expect(screen.queryByText("Day close")).not.toBeInTheDocument();
  });

  it("finance deposits a picked in-transit session; the button is off until one is picked and unposted rows cannot be picked", async () => {
    await postClose("ses-seed-05");
    as("usr-farah", <DayClose />);
    const box = await screen.findByRole("checkbox", { name: "Select ses-seed-05" });
    expect(screen.getByRole("checkbox", { name: "Select ses-seed-06" })).toBeDisabled();
    expect(screen.getByText(/Cash in transit: .*10397\.00/)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Record bank deposit" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Deposit date"), { target: { value: ON } });
    fireEvent.click(box);
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(await screen.findByText("Deposited DEP-000001")).toBeInTheDocument();
    expect(await screen.findByText("No cash is in transit.")).toBeInTheDocument();
    expect(await deposits()).toHaveLength(1);
  });

  it("finance posts the seeded matched rows once: the button goes and three rows show Posted", async () => {
    as("usr-farah", <Settlements />);
    fireEvent.click(await screen.findByRole("button", { name: "Post matched rows" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Post matched rows" })).not.toBeInTheDocument());
    const table = screen.getByRole("table", { name: "Rows of STL-000001" });
    expect(within(table).getAllByText("Posted")).toHaveLength(3);
    expect(within(table).getByText(/Unmatched: No order or till session has this ref/)).toBeInTheDocument();
    expect(ofType(await journals(), "settlement")).toHaveLength(3);
  });

  it("a pasted file with a bad line shows the line and keeps Import off", async () => {
    as("usr-farah", <Settlements />);
    const area = await screen.findByLabelText("Settlement file (CSV)");
    fireEvent.change(area, { target: { value: `${H}\nDEMO-PAY-100233,₹4598,0,0,4598,2026-12-12` } });
    expect(await screen.findByText(/^Line 2: gross must be/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import settlement" })).toBeDisabled();
    expect(await settlements()).toHaveLength(1);
  });
});

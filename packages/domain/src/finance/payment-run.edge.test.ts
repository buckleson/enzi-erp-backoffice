import { describe, expect, it } from "vitest";

import { USER_ROLES } from "../masters";
import type { Ctx } from "../procurement/requisition";
import { paymentsDue, type PayableInvoice, type PayableNote } from "./payables";
import {
  approveRun,
  cancelRun,
  generateBankList,
  makeRun,
  markPaid,
  nextRunNumber,
  payeeProblem,
  RUN_STATUSES,
  type Payee,
  type PayeeBank,
  type PaymentRun,
  type RunData,
  type RunInput,
  type RunStatus,
} from "./payment-run";

type Role = (typeof USER_ROLES)[number];
const AT = "2026-12-14T10:00:00Z";
const user = (id: string, role: Role): Ctx => ({ user: { id, name: id, role }, at: AT });
/** An account switched off: `can()` reads `status`, which Actor does not declare. */
const inactive = (id: string, role: Role): Ctx => {
  const u = { id, name: id, role, status: "inactive" as const };
  return { user: u, at: AT };
};
const finance = user("fin1", "finance");
const finance2 = user("fin2", "finance");
const founder = user("boss", "founder");
const PAYERS: readonly Role[] = ["finance", "founder"];

const inv = (id: string, over: Partial<PayableInvoice> = {}): PayableInvoice => ({ id, number: `INV-${id}`, supplierId: "s1", poId: "po", dueDate: "2026-12-10", status: "approved", currency: "SGD", totalMinor: 10000, ...over });
const note = (id: string, over: Partial<PayableNote> = {}): PayableNote => ({ id, number: `DN-${id}`, supplierId: "s1", type: "debit-note", status: "acknowledged", raisedOn: "2026-12-01", currency: "SGD", totalMinor: 2500, ...over });
const bank = (over: Partial<PayeeBank> = {}): PayeeBank => ({ accountName: "Acme Ltd", accountNo: "123", swift: "DBSSSGSG", verifiedBy: "u9", ...over });
const sup = (id: string, over: Partial<Payee> = {}): Payee => ({ id, name: `Sup ${id}`, status: "active", bank: bank(), ...over });
const data = (over: Partial<RunData> = {}): RunData => ({
  invoices: [inv("a"), inv("b"), inv("c", { supplierId: "s2" })],
  notes: [note("n1"), note("n2", { supplierId: "s2" })],
  suppliers: [sup("s1"), sup("s2")],
  runs: [],
  ...over,
});
const item = (supplierId: string, invoiceIds: string[], creditNoteIds: string[] = []) => ({ supplierId, invoiceIds, creditNoteIds });
const input = (over: Partial<RunInput> = {}): RunInput => ({ companyId: "co-sg", currency: "SGD", payDate: "2026-12-15", items: [item("s1", ["a", "b"], ["n1"])], ...over });
const err = (r: { ok: true } | { ok: false; error: string }) => (r.ok ? "ok" : r.error);
const ok = <P>(r: { ok: true; patch: P } | { ok: false; error: string }): P => {
  if (!r.ok) throw new Error(r.error);
  return r.patch;
};
const draft = (i: RunInput = input(), d: RunData = data(), ctx: Ctx = finance): PaymentRun => ok(makeRun(i, d, ctx));
const inStatus = (status: RunStatus, over: Partial<PaymentRun> = {}): PaymentRun => ({ ...draft(), status, ...over });
const approved = () => {
  const d = draft();
  return { ...d, ...ok(approveRun(d, founder)) };
};
const generated = () => {
  const a = approved();
  const { csv: _csv, ...patch } = ok(generateBankList(a, data().suppliers, finance));
  return { ...a, ...patch };
};
const csvOf = (suppliers: readonly Payee[], run: PaymentRun = approved()) => ok(generateBankList(run, suppliers, finance)).csv;
const csvRows = (csv: string) => csv.split("\r\n");

describe("makeRun: who and where", () => {
  it.each(USER_ROLES)("%s may make a run only if finance or founder", (role) => {
    expect(makeRun(input(), data(), user("x", role)).ok).toBe(PAYERS.includes(role));
  });
  it.each(PAYERS)("an inactive %s cannot make a run", (role) => {
    expect(err(makeRun(input(), data(), inactive("x", role)))).toMatch(/Only finance/);
  });
  it.each(["co-in", "CO-SG", "co-sg ", ""])("refuses company %j", (companyId) => {
    expect(err(makeRun(input({ companyId }), data(), finance))).toMatch(/Singapore pays/);
  });
  it("refuses an impossible pay date", () => {
    expect(makeRun(input({ payDate: "2026-02-30" }), data(), finance).ok).toBe(false);
  });
  it("refuses an empty run", () => expect(err(makeRun(input({ items: [] }), data(), finance))).toMatch(/at least one supplier/));
});

describe("makeRun: invoices", () => {
  it.each(["draft", "matched", "difference", "paid"] as const)("refuses a %s invoice as not approved", (status) => {
    expect(err(makeRun(input(), data({ invoices: [inv("a", { status }), inv("b")] }), finance))).toMatch(/not approved/);
  });
  it("refuses an on-hold invoice with its own reason", () => {
    expect(err(makeRun(input(), data({ invoices: [inv("a"), inv("b", { status: "on-hold" })] }), finance))).toMatch(/INV-b is on hold/);
  });
  it("refuses an unknown invoice and an invoice of another supplier", () => {
    expect(err(makeRun(input({ items: [item("s1", ["zz"])] }), data(), finance))).toMatch(/zz is not an invoice of Sup s1/);
    expect(err(makeRun(input({ items: [item("s1", ["c"])] }), data(), finance))).toMatch(/c is not an invoice of Sup s1/);
  });
  it("refuses the same invoice twice for one supplier", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a", "a"])] }), data(), finance))).toMatch(/chosen twice/);
  });
  it("refuses a supplier with credits but no invoices", () => {
    expect(err(makeRun(input({ items: [item("s1", [], ["n1"])] }), data(), finance))).toMatch(/at least one invoice/);
  });
  it.each(["draft", "approved", "file-generated"] as const)("refuses an invoice held by a %s run", (status) => {
    const held = inStatus(status);
    expect(err(makeRun(input({ items: [item("s1", ["a"])] }), data({ runs: [held] }), finance))).toMatch(/already in a payment run/);
  });
  it("refuses an invoice in another currency, nothing converted", () => {
    expect(err(makeRun(input({ currency: "USD", items: [item("s1", ["a"])] }), data(), finance))).toMatch(/INV-a is in SGD, the run in USD/);
  });
});

describe("makeRun: credits", () => {
  it("refuses an unknown credit and a credit of another supplier", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a"], ["nope"])] }), data(), finance))).toMatch(/nope is not a note of Sup s1/);
    expect(err(makeRun(input({ items: [item("s1", ["a"], ["n2"])] }), data(), finance))).toMatch(/n2 is not a note of Sup s1/);
  });
  it("refuses the same credit twice", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a", "b"], ["n1", "n1"])] }), data(), finance))).toMatch(/DN-n1 is chosen twice/);
  });
  it.each([{ status: "raised" }, { status: "settled" }, { type: "goods-return" }, { type: "credit-note-request" }] as const)("refuses a credit that is not an acknowledged debit note (%j)", (over) => {
    expect(err(makeRun(input(), data({ notes: [note("n1", over)] }), finance))).toMatch(/not an acknowledged debit note/);
  });
  it.each(["draft", "approved", "file-generated", "paid"] as const)("refuses a credit already used by a %s run", (status) => {
    const prior = inStatus(status, { items: [{ supplierId: "s1", invoiceIds: ["other"], creditNoteIds: ["n1"], amountMinor: 1, reference: "PMT-SG-0001-1" }] });
    expect(err(makeRun(input(), data({ runs: [prior] }), finance))).toMatch(/already applied/);
  });
  it("a credit of a cancelled run can be used again", () => {
    const prior = inStatus("cancelled");
    expect(draft(input(), data({ runs: [prior] })).items[0]!.amountMinor).toBe(17500);
  });
  it("refuses a credit in another currency", () => {
    expect(err(makeRun(input(), data({ notes: [note("n1", { currency: "USD" })] }), finance))).toMatch(/DN-n1 is in USD/);
  });
});

describe("makeRun: netting", () => {
  it("refuses a net of exactly zero", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a"], ["n1"])] }), data({ notes: [note("n1", { totalMinor: 10000 })] }), finance))).toMatch(/nets to 0\.00 SGD; nothing to pay/);
  });
  it("refuses credits above the invoices", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a"], ["n1"])] }), data({ notes: [note("n1", { totalMinor: 10001 })] }), finance))).toMatch(/nets to -0\.01 SGD/);
  });
  it("accepts a net of one minor unit", () => {
    expect(draft(input({ items: [item("s1", ["a"], ["n1"])] }), data({ notes: [note("n1", { totalMinor: 9999 })] })).items[0]!.amountMinor).toBe(1);
  });
  it("refuses a zero-value invoice with no credits", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a"])] }), data({ invoices: [inv("a", { totalMinor: 0 })] }), finance))).toMatch(/nothing to pay/);
  });
  it("nets per supplier: one supplier's credit never lowers another's amount", () => {
    const run = draft(input({ items: [item("s1", ["a"]), item("s2", ["c"], ["n2"])] }));
    expect(run.items.map((i) => [i.supplierId, i.amountMinor, i.reference])).toEqual([
      ["s1", 10000, "PMT-SG-0001-1"],
      ["s2", 7500, "PMT-SG-0001-2"],
    ]);
  });
  it("refuses the whole run when any one supplier nets to zero or less", () => {
    const d = data({ notes: [note("n1"), note("n2", { supplierId: "s2", totalMinor: 10000 })] });
    expect(err(makeRun(input({ items: [item("s1", ["a"]), item("s2", ["c"], ["n2"])] }), d, finance))).toMatch(/Sup s2 nets to 0\.00/);
  });
});

describe("makeRun: suppliers and banks", () => {
  it("refuses a supplier listed twice", () => {
    expect(err(makeRun(input({ items: [item("s1", ["a"]), item("s1", ["b"])] }), data(), finance))).toMatch(/twice/);
  });
  it("refuses an unknown supplier", () => {
    expect(err(makeRun(input({ items: [item("s9", ["a"])] }), data(), finance))).toMatch(/s9 does not exist/);
  });
  it("refuses an on-hold supplier", () => {
    expect(err(makeRun(input(), data({ suppliers: [sup("s1", { status: "on-hold" })] }), finance))).toMatch(/not active/);
  });
  it.each([
    ["blank account name", { accountName: "  " }, /incomplete/],
    ["blank account no", { accountNo: "" }, /incomplete/],
    ["no IFSC or SWIFT", { swift: undefined }, /incomplete/],
    ["whitespace SWIFT only", { swift: "   " }, /incomplete/],
    ["unverified", { verifiedBy: undefined }, /not verified/],
    ["verified by blank", { verifiedBy: " " }, /not verified/],
  ] as const)("refuses a bank with %s", (_label, over, re) => {
    expect(err(makeRun(input(), data({ suppliers: [sup("s1", { bank: bank(over) })] }), finance))).toMatch(re);
  });
  it("accepts IFSC without SWIFT", () => {
    expect(payeeProblem(bank({ swift: undefined, ifsc: "HDFC0001234" }))).toBeNull();
  });
});

describe("makeRun: numbering and record", () => {
  it("starts at PMT-SG-0001 and uses it as the id", () => {
    expect(draft()).toMatchObject({ id: "PMT-SG-0001", number: "PMT-SG-0001", status: "draft", currency: "SGD", payDate: "2026-12-15", madeBy: { id: "fin1", name: "fin1" }, createdAt: AT });
  });
  it("takes max + 1 across existing runs of any status, never filling gaps", () => {
    const runs = [inStatus("cancelled", { number: "PMT-SG-0001" }), inStatus("paid", { number: "PMT-SG-0003", items: [] })];
    const run = draft(input(), data({ runs }));
    expect(run.number).toBe("PMT-SG-0004");
    expect(run.items[0]!.reference).toBe("PMT-SG-0004-1");
  });
  it("ignores numbers not in the PMT-SG-nnnn shape and grows past four digits", () => {
    expect(nextRunNumber([])).toBe("PMT-SG-0001");
    expect(nextRunNumber(["PMT-IN-0050", "pmt-sg-0009", "PMT-SG-0002-1", " PMT-SG-0008"])).toBe("PMT-SG-0001");
    expect(nextRunNumber(["PMT-SG-9999"])).toBe("PMT-SG-10000");
  });
  it("writes one history line naming the maker", () => {
    expect(draft().history).toEqual([expect.objectContaining({ at: AT, text: expect.stringContaining("fin1 made PMT-SG-0001") })]);
  });
  it("copies the chosen ids: later changes to the input do not reach the run, and the data is not touched", () => {
    const i = input();
    const d = data();
    const frozen: RunData = Object.freeze({ ...d, invoices: Object.freeze([...d.invoices]), notes: Object.freeze([...d.notes]), runs: Object.freeze([]) });
    const run = draft(i, frozen);
    i.items[0]!.invoiceIds.push("zz");
    i.items[0]!.creditNoteIds.length = 0;
    expect(run.items[0]!.invoiceIds).toEqual(["a", "b"]);
    expect(run.items[0]!.creditNoteIds).toEqual(["n1"]);
  });
});

describe("approveRun", () => {
  it.each(USER_ROLES)("%s may approve only if finance or founder", (role) => {
    expect(approveRun(draft(), user("other", role)).ok).toBe(PAYERS.includes(role));
  });
  it.each(PAYERS)("an inactive %s cannot approve", (role) => {
    expect(err(approveRun(draft(), inactive("other", role)))).toMatch(/Only finance/);
  });
  it("founder makes and the same founder approves: refused", () => {
    expect(err(approveRun(draft(input(), data(), founder), founder))).toMatch(/Someone other/);
  });
  it("the maker is matched by id, not by role or name", () => {
    const sameIdOtherName: Ctx = { user: { id: "fin1", name: "Someone Else", role: "founder" }, at: AT };
    expect(err(approveRun(draft(), sameIdOtherName))).toMatch(/Someone other/);
    expect(approveRun(draft(), finance2).ok).toBe(true);
  });
  it("finance makes, founder approves: OK and recorded without touching the run", () => {
    const d = draft();
    const before = structuredClone(d);
    const p = ok(approveRun(d, founder));
    expect(p).toMatchObject({ status: "approved", approvedBy: { id: "boss", name: "boss" }, approvedAt: AT });
    expect(p.history).toHaveLength(2);
    expect(d).toEqual(before);
  });
  it("founder makes, finance approves: OK", () => {
    expect(approveRun(draft(input(), data(), founder), finance).ok).toBe(true);
  });
  it.each(RUN_STATUSES.filter((s) => s !== "draft"))("refuses a %s run", (status) => {
    expect(err(approveRun(inStatus(status), founder))).toMatch(/only a draft can be approved/);
  });
});

describe("generateBankList", () => {
  it.each(USER_ROLES)("%s may make the bank list only if finance or founder", (role) => {
    expect(generateBankList(approved(), data().suppliers, user("x", role)).ok).toBe(PAYERS.includes(role));
  });
  it.each(PAYERS)("an inactive %s cannot make the bank list", (role) => {
    expect(err(generateBankList(approved(), data().suppliers, inactive("x", role)))).toMatch(/Only finance/);
  });
  it.each(["draft", "paid", "cancelled"] as const)("refuses a %s run", (status) => {
    expect(err(generateBankList(inStatus(status), data().suppliers, finance))).toMatch(/approve it before/);
  });
  it("is made once: a second call on the generated run is refused", () => {
    expect(err(generateBankList(generated(), data().suppliers, finance))).toMatch(/already made; it is made once/);
  });
  it("is refused if generatedAt is set even when the status still says approved", () => {
    expect(err(generateBankList({ ...approved(), generatedAt: AT }, data().suppliers, finance))).toMatch(/made once/);
  });
  it("re-checks the payee: a bank unverified or a supplier gone since approval is refused", () => {
    expect(err(generateBankList(approved(), [sup("s1", { bank: bank({ verifiedBy: undefined }) })], finance))).toMatch(/Sup s1 cannot be paid: its bank account is not verified/);
    expect(err(generateBankList(approved(), [], finance))).toMatch(/s1 cannot be paid: it does not exist/);
  });
  it("writes the header, one row per item, CRLF line ends and a trailing CRLF", () => {
    const run = approved();
    const p = ok(generateBankList(run, data().suppliers, finance));
    expect(csvRows(p.csv)).toEqual(["Payee,Account name,Account no,IFSC/SWIFT,Amount,Currency,Reference", "Sup s1,Acme Ltd,123,DBSSSGSG,175.00,SGD,PMT-SG-0001-1", ""]);
    expect(p).toMatchObject({ status: "file-generated", generatedAt: AT, generatedBy: "fin1" });
    expect(p.history).toHaveLength(run.history.length + 1);
    expect(run.status).toBe("approved");
  });
  it("prints amounts in major units with 2 decimals", () => {
    const one = draft(input({ items: [item("s1", ["a"], ["n1"])] }), data({ notes: [note("n1", { totalMinor: 9995 })] }));
    const run = { ...one, ...ok(approveRun(one, founder)) };
    expect(csvRows(csvOf(data().suppliers, run))[1]).toContain(",0.05,SGD,");
  });
  it("uses IFSC when present, SWIFT otherwise, SWIFT when IFSC is blank", () => {
    expect(csvRows(csvOf([sup("s1", { bank: bank({ ifsc: "HDFC0001234", swift: "DBSSSGSG" }) })]))[1]).toContain(",HDFC0001234,");
    expect(csvRows(csvOf([sup("s1", { bank: bank({ ifsc: "  ", swift: "DBSSSGSG" }) })]))[1]).toContain(",DBSSSGSG,");
  });
  it("quotes commas, doubles quotes and keeps newlines inside a quoted cell", () => {
    const csv = csvOf([sup("s1", { name: 'Acme, "Best" Ltd', bank: bank({ accountName: "Line1\nLine2" }) })]);
    expect(csv).toContain('"Acme, ""Best"" Ltd","Line1\nLine2",123,');
  });
  it.each(["=cmd|' /C calc'!A0", "+SUM(A1)", "-2+3", "@SUM(A1)"])("guards a payee name starting with a formula sign: %s", (name) => {
    const row = csvRows(csvOf([sup("s1", { name })]))[1]!;
    expect(row.startsWith(`'${name},`)).toBe(true);
  });
  it("guards and quotes a formula that also holds a comma", () => {
    expect(csvRows(csvOf([sup("s1", { name: "=HYPERLINK(a,b)" })]))[1]!.startsWith(`"'=HYPERLINK(a,b)",`)).toBe(true);
  });
  it("guards the account name and number too", () => {
    expect(csvRows(csvOf([sup("s1", { bank: bank({ accountName: "@evil", accountNo: "+6512345" }) })]))[1]).toContain(",'@evil,'+6512345,");
  });
  it("leaves a sign in the middle alone", () => {
    expect(csvRows(csvOf([sup("s1", { name: "A=B+C" })]))[1]!.startsWith("A=B+C,")).toBe(true);
  });
  it("lists items in run order with their references", () => {
    const d = draft(input({ items: [item("s2", ["c"]), item("s1", ["a"])] }));
    const run = { ...d, ...ok(approveRun(d, founder)) };
    const rows = csvRows(csvOf(data().suppliers, run));
    expect(rows[1]).toMatch(/^Sup s2,.*,PMT-SG-0001-1$/);
    expect(rows[2]).toMatch(/^Sup s1,.*,PMT-SG-0001-2$/);
  });
});

describe("markPaid", () => {
  it.each(USER_ROLES)("%s may mark paid only if finance or founder", (role) => {
    expect(markPaid(generated(), "2026-12-15", user("x", role)).ok).toBe(PAYERS.includes(role));
  });
  it.each(PAYERS)("an inactive %s cannot mark paid", (role) => {
    expect(err(markPaid(generated(), "2026-12-15", inactive("x", role)))).toMatch(/Only finance/);
  });
  it.each(["draft", "approved", "paid", "cancelled"] as const)("refuses a %s run (the file must exist first)", (status) => {
    expect(err(markPaid(inStatus(status), "2026-12-15", finance))).toMatch(/make the bank list before/);
  });
  it.each(["", "15/12/2026", "2026-12-5", "2026-12-15T00:00:00Z"])("refuses pay date %j", (day) => {
    expect(err(markPaid(generated(), day, finance))).toMatch(/YYYY-MM-DD/);
  });
  it("refuses an impossible calendar day", () => {
    expect(err(markPaid(generated(), "2026-02-30", finance))).toMatch(/YYYY-MM-DD/);
  });
  it("records the pay date and keeps earlier history", () => {
    const g = generated();
    const p = ok(markPaid(g, "2026-12-15", founder));
    expect(p).toMatchObject({ status: "paid", paidOn: "2026-12-15", paidAt: AT });
    expect(p.history!.slice(0, g.history.length)).toEqual(g.history);
    expect(g.status).toBe("file-generated");
  });
});

describe("cancelRun", () => {
  it.each(USER_ROLES)("%s may cancel only if finance or founder", (role) => {
    expect(cancelRun(draft(), user("x", role)).ok).toBe(PAYERS.includes(role));
  });
  it.each(PAYERS)("an inactive %s cannot cancel", (role) => {
    expect(err(cancelRun(draft(), inactive("x", role)))).toMatch(/Only finance/);
  });
  it.each(["draft", "approved"] as const)("cancels a %s run", (status) => {
    expect(ok(cancelRun(inStatus(status), finance))).toMatchObject({ status: "cancelled", cancelledAt: AT });
  });
  it.each(["file-generated", "paid", "cancelled"] as const)("refuses a %s run", (status) => {
    expect(err(cancelRun(inStatus(status), finance))).toMatch(/only a draft or approved run can be cancelled/);
  });
  it("the maker may cancel their own run (no four-eyes rule on cancel)", () => {
    expect(cancelRun(draft(), finance).ok).toBe(true);
  });
});

describe("the flow end to end", () => {
  it("draft -> approved -> file-generated -> paid, then nothing else moves it", () => {
    const g = generated();
    const paid = { ...g, ...ok(markPaid(g, "2026-12-15", founder)) };
    expect(paid.history.map((h) => h.text)).toEqual([
      expect.stringContaining("made PMT-SG-0001"),
      expect.stringContaining("approved PMT-SG-0001"),
      expect.stringContaining("made the bank list"),
      expect.stringContaining("marked PMT-SG-0001 paid on 2026-12-15"),
    ]);
    expect(approveRun(paid, finance2).ok).toBe(false);
    expect(generateBankList(paid, data().suppliers, finance).ok).toBe(false);
    expect(markPaid(paid, "2026-12-16", finance).ok).toBe(false);
    expect(cancelRun(paid, finance).ok).toBe(false);
  });
  it("a cancelled run is final", () => {
    const c = { ...draft(), ...ok(cancelRun(draft(), finance)) };
    expect(approveRun(c, founder).ok).toBe(false);
    expect(generateBankList(c, data().suppliers, finance).ok).toBe(false);
    expect(markPaid(c, "2026-12-15", finance).ok).toBe(false);
    expect(cancelRun(c, finance).ok).toBe(false);
  });
  it("cancelling frees the invoices (due again, can go in a new run) and the credits", () => {
    const d = draft();
    const invoices = data().invoices;
    expect(paymentsDue(invoices, [d], "2026-12-14").map((i) => i.id)).toEqual(["c"]);
    const c = { ...d, ...ok(cancelRun(d, finance)) };
    expect(paymentsDue(invoices, [c], "2026-12-14").map((i) => i.id).sort()).toEqual(["a", "b", "c"]);
    const again = draft(input(), data({ runs: [c] }));
    expect(again).toMatchObject({ number: "PMT-SG-0002", items: [expect.objectContaining({ amountMinor: 17500 })] });
  });
  it("a paid run keeps its credits used for a later run", () => {
    const g = generated();
    const paid = { ...g, ...ok(markPaid(g, "2026-12-15", founder)) };
    const d = data({ runs: [paid], invoices: [...data().invoices, inv("d")] });
    expect(err(makeRun(input({ items: [item("s1", ["d"], ["n1"])] }), d, finance))).toMatch(/already applied/);
    expect(err(makeRun(input({ items: [item("s1", ["a"])] }), d, finance))).toMatch(/already in a payment run/);
  });
});

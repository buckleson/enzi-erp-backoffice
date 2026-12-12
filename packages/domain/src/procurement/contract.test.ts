import { describe, expect, it } from "vitest";
import { ContractSchema, contractAttention, contractStatus, daysLeft, latePenalty, renewalDraft, type Contract } from "./contract";

const base: Contract = {
  id: "c1", createdAt: "x", updatedAt: "x", title: "Jersey rate agreement", supplierId: "sup-shree",
  ownerId: "usr-aditi", startDate: "2026-01-01", endDate: "2026-12-31", valueInr: 100,
};

describe("contractStatus", () => {
  it("is active at 61 days left", () => expect(contractStatus(base, "2026-10-31")).toBe("active"));
  it("is expiring at 60 days left", () => expect(contractStatus(base, "2026-11-01")).toBe("expiring"));
  it("is expiring on the end date itself", () => expect(contractStatus(base, "2026-12-31")).toBe("expiring"));
  it("is expired the day after", () => expect(contractStatus(base, "2027-01-01")).toBe("expired"));
  it("is renewed once a next period exists, even past the end date", () => {
    expect(contractStatus({ ...base, renewedToId: "c2" }, "2028-01-01")).toBe("renewed");
  });
});

describe("daysLeft", () => {
  it("counts across a leap day", () => {
    expect(daysLeft({ endDate: "2028-03-01" }, "2028-02-28")).toBe(2);
  });
  it("is negative after the end", () => expect(daysLeft(base, "2027-01-10")).toBe(-10));
});

describe("renewalDraft", () => {
  it("starts the day after and keeps the same length", () => {
    const next = renewalDraft(base);
    expect(next.startDate).toBe("2027-01-01");
    expect(next.endDate).toBe("2027-12-31");
    expect(next.renewedFromId).toBe("c1");
    expect(next.supplierId).toBe("sup-shree");
  });
  it("handles a one-day contract", () => {
    const next = renewalDraft({ ...base, startDate: "2026-02-28", endDate: "2026-02-28" });
    expect([next.startDate, next.endDate]).toEqual(["2026-03-01", "2026-03-01"]);
  });
});

describe("contractAttention", () => {
  it("is undefined while active or after renewal", () => {
    expect(contractAttention(base, "Shree", "2026-06-01")).toBeUndefined();
    expect(contractAttention({ ...base, renewedToId: "c2" }, "Shree", "2026-12-20")).toBeUndefined();
  });
  it("warns when expiring and is critical within 14 days", () => {
    expect(contractAttention(base, "Shree", "2026-11-01")?.severity).toBe("warning");
    const item = contractAttention(base, "Shree", "2026-12-20");
    expect(item).toMatchObject({ kind: "contract-expiring", severity: "critical", ownerId: "usr-aditi", dueAt: "2026-12-31" });
  });
  it("reports an ended contract", () => {
    expect(contractAttention(base, "Shree", "2027-02-01")?.title).toBe("Shree contract has ended");
  });
});

describe("ContractSchema", () => {
  it("refuses an end date before the start", () => {
    expect(ContractSchema.safeParse({ ...base, endDate: "2025-12-31" }).success).toBe(false);
  });
});

describe("latePenalty", () => {
  const ln = (dueDate: string, qty = 100, rate = 10) => ({ id: "l", materialId: "m", qty, uom: "m" as const, rate, taxPct: 5, tolerancePct: 0, dueDate, receivedQty: 0, invoicedQty: 0 });
  const terms = { latePenaltyPctPerWeek: 0.5, latePenaltyCapPct: 5 };
  it("charges the percent per whole late week", () => {
    expect(latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-12-15")).toBe(10); // 1000 x 0.5% x 2
    expect(latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-12-14")).toBe(5); // 13 days = 1 week
  });
  it("caps at the cap percent of the line value", () => {
    expect(latePenalty({ lines: [ln("2026-01-01")] }, terms, "2026-12-15")).toBe(50);
  });
  it("is 0 when on time, under a week late, or without a contract or terms", () => {
    expect(latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-12-01")).toBe(0);
    expect(latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-12-07")).toBe(0);
    expect(latePenalty({ lines: [ln("2026-12-01")] }, undefined, "2026-12-30")).toBe(0);
    expect(latePenalty({ lines: [ln("2026-12-01")] }, {}, "2026-12-30")).toBe(0);
  });
  it("only counts late lines and rounds to the paisa", () => {
    expect(latePenalty({ lines: [ln("2026-12-01", 3, 3.33), ln("2027-01-01")] }, { latePenaltyPctPerWeek: 1 }, "2026-12-08")).toBe(0.1);
  });
  it("refuses a timestamp instead of a local date", () => {
    expect(() => latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-12-15T00:30:00+05:30")).toThrow(/YYYY-MM-DD/);
    expect(() => latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-13-01")).toThrow(/YYYY-MM-DD/);
    expect(() => latePenalty({ lines: [ln("2026-12-01")] }, terms, "2026-02-30")).toThrow(/YYYY-MM-DD/);
  });
  it("an old contract without the fields parses", () => expect(ContractSchema.safeParse(base).success).toBe(true));
});

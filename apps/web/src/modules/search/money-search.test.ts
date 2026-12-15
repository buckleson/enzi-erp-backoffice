import { describe, expect, it } from "vitest";
import { searchAll, type SearchData } from "./search";

const d = {
  pos: [], suppliers: [], materials: [], requisitions: [], rfqs: [], samples: [],
  journals: [{ id: "JE-SG-2627-0001", number: "JE-SG-2627-0001", date: "2026-12-01", memo: "Rent" }],
  paymentRuns: [{ id: "PMT-SG-0001", number: "PMT-SG-0001", payDate: "2026-12-05", status: "paid" }],
  landedCosts: [{ id: "lc-1", number: "LC-000001", status: "posted" }],
} as unknown as SearchData;

describe("search finds Money numbers", () => {
  it("JE-, PMT- and LC- numbers link to their records", () => {
    expect(searchAll(d, "je-sg", { role: "finance" })[0]).toMatchObject({ group: "Journals", label: "JE-SG-2627-0001", href: "/money/journals/view?id=JE-SG-2627-0001" });
    expect(searchAll(d, "pmt-", { role: "finance" })[0]).toMatchObject({ group: "Payment runs", label: "PMT-SG-0001" });
    expect(searchAll(d, "lc-0", { role: "finance" })[0]).toMatchObject({ group: "Landed costs", label: "LC-000001" });
  });
  it("founder and auditor see them; roles without Money see nothing", () => {
    for (const role of ["founder", "auditor"] as const) expect(searchAll(d, "-", { role }).length).toBe(3);
    for (const role of ["sourcing", "store", "warehouse", "qc", "designer", "support"] as const) expect(searchAll(d, "-", { role })).toEqual([]);
  });
  it("an empty query gives nothing, and an inactive user nothing", () => {
    expect(searchAll(d, "  ", { role: "finance" })).toEqual([]);
    expect(searchAll(d, "je-", { role: "finance", status: "inactive" })).toEqual([]);
  });
});

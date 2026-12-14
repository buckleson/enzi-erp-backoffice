// S6.15 edges (ADR-058 + addendum 1, BR-E1-06): supplier bank needs an IFSC or a SWIFT code; verification stamps are optional.
import { describe, expect, it } from "vitest";
import { SupplierBankSchema, SupplierSchema } from "./masters";

const stamp = { id: "x1", createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" };
const base = { ...stamp, name: "Valbiella", kind: "mill", country: "Italy", currency: "EUR", paymentTerms: "Net 60", status: "active", rating: 4, contacts: [] };
const acct = { accountName: "Tessitura Valbiella Ltd", accountNo: "7001111111" };
const bankOk = (b: object) => SupplierBankSchema.safeParse({ ...acct, ...b }).success;
const bankPaths = (b: object) => {
  const r = SupplierBankSchema.safeParse({ ...acct, ...b });
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};
const supplierPaths = (bank: object) => {
  const r = SupplierSchema.safeParse({ ...base, bank: { ...acct, ...bank } });
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("IFSC format", () => {
  it("accepts HDFC0001234 and a letter-heavy branch code", () => {
    expect(bankOk({ ifsc: "HDFC0001234" })).toBe(true);
    expect(bankOk({ ifsc: "SBIN0ABC123" })).toBe(true);
  });
  it.each([
    ["lower case", "hdfc0001234"],
    ["10 chars", "HDFC000123"],
    ["12 chars", "HDFC00012345"],
    ["5th char not 0", "HDFC1001234"],
    ["5th char letter O", "HDFCO001234"],
    ["digit in bank code", "HDF10001234"],
    ["inner space", "HDFC 001234"],
    ["empty string", ""],
  ])("refuses %s at bank.ifsc", (_l, ifsc) => {
    expect(bankOk({ ifsc })).toBe(false);
    expect(supplierPaths({ ifsc })).toContain("bank.ifsc");
  });
});

describe("SWIFT format", () => {
  it.each([
    ["8 chars", "BCITITMM"],
    ["11 chars", "TGBATRISXXX"],
    ["digits in location", "HABBPK12"],
    ["digits in branch", "HABBPKKA123"],
  ])("accepts %s", (_l, swift) => expect(bankOk({ swift })).toBe(true));
  it.each([
    ["lower case", "bcititmm"],
    ["7 chars", "BCITITM"],
    ["9 chars", "BCITITMMX"],
    ["10 chars", "BCITITMMXX"],
    ["12 chars", "TGBATRISXXXX"],
    ["digit in bank code", "BC1TITMM"],
    ["digit in country", "BCIT1TMM"],
    ["empty string", ""],
  ])("refuses %s at bank.swift", (_l, swift) => {
    expect(bankOk({ swift })).toBe(false);
    expect(supplierPaths({ swift })).toContain("bank.swift");
  });
});

describe("IFSC or SWIFT", () => {
  it("neither is refused with one message at bank.ifsc", () => {
    const r = SupplierBankSchema.safeParse(acct);
    expect(r.success).toBe(false);
    expect(r.success ? [] : r.error.issues.map((i) => i.message)).toEqual(["Enter an IFSC or a SWIFT code"]);
    expect(bankPaths({})).toEqual(["ifsc"]);
    expect(supplierPaths({})).toEqual(["bank.ifsc"]);
  });
  it("both present is accepted", () => expect(bankOk({ ifsc: "HDFC0001234", swift: "HDFCINBB" })).toBe(true));
  it("a valid SWIFT does not rescue an invalid IFSC", () => expect(bankPaths({ ifsc: "HDFC1001234", swift: "HDFCINBB" })).toEqual(["ifsc"]));
  it("explicit undefined for both is refused", () => expect(bankOk({ ifsc: undefined, swift: undefined })).toBe(false));
});

describe("verification stamps", () => {
  it("a legacy IFSC-only record with no stamps loads", () => {
    const r = SupplierSchema.safeParse({ ...base, country: "India", bank: { accountName: "Shree", accountNo: "50200012345678", ifsc: "HDFC0001234" } });
    expect(r.success).toBe(true);
    expect(r.success && r.data.bank).toEqual({ accountName: "Shree", accountNo: "50200012345678", ifsc: "HDFC0001234" });
  });
  it("keeps changedBy/At and verifiedBy/At", () => {
    const b = { ...acct, swift: "BCITITMM", changedBy: "usr-aditi", changedAt: "2026-11-04", verifiedBy: "usr-sujith", verifiedAt: "2026-11-12" };
    const r = SupplierBankSchema.safeParse(b);
    expect(r.success && r.data).toEqual(b);
  });
  it("changed but not yet verified is valid", () => expect(bankOk({ ifsc: "SBIN0000456", changedBy: "usr-farah", changedAt: "2026-12-10" })).toBe(true));
  it.each(["changedBy", "verifiedBy"])("an empty %s is refused", (k) => {
    expect(bankPaths({ ifsc: "HDFC0001234", [k]: "" })).toEqual([k]);
  });
});

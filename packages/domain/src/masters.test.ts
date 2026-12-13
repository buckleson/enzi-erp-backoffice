import { describe, expect, it } from "vitest";
import { MaterialSchema, SupplierInputSchema, SupplierSchema, nextNumber } from "./masters";

const stamp = { id: "x", createdAt: "2026-01-01", updatedAt: "2026-01-01" };

describe("nextNumber", () => {
  it("starts at 1 when empty", () => {
    expect(nextNumber("PO-IN", [])).toBe("PO-IN-000001");
  });
  it("increments the highest and ignores other prefixes", () => {
    expect(nextNumber("PO-IN", ["PO-IN-000212", "PO-IN-000009", "PO-SG-000900", "junk"])).toBe("PO-IN-000213");
  });
});

describe("schemas", () => {
  it("rejects a bad supplier", () => {
    const r = SupplierSchema.safeParse({ ...stamp, name: "", kind: "x", rating: 9 });
    expect(r.success).toBe(false);
  });
  it("accepts a material", () => {
    expect(
      MaterialSchema.safeParse({ ...stamp, kind: "fabric", code: "F1", name: "Jersey", uom: "m" }).success,
    ).toBe(true);
  });
});

describe("supplier address, tax and contacts", () => {
  const base = { ...stamp, name: "Shree", kind: "mill", country: "India", currency: "INR", paymentTerms: "Net 30", status: "active", rating: 4 };
  const ok = (extra: object, contacts: object[] = [{ name: "Ravi", email: "r@example.com" }]) => SupplierSchema.safeParse({ ...base, contacts, ...extra }).success;
  it("loads an old supplier without the new fields", () => expect(ok({})).toBe(true));
  it("accepts a valid GSTIN, PAN and IFSC and rejects wrong ones", () => {
    expect(ok({ gstin: "24AAAPS1234C1ZK", pan: "AAAPS1234C", bank: { accountName: "A", accountNo: "1", ifsc: "HDFC0001234" } })).toBe(true);
    expect(ok({ gstin: "24AAAPS1234C1Z" })).toBe(false);
    expect(ok({ pan: "AAAPS1234" })).toBe(false);
    expect(ok({ bank: { accountName: "A", accountNo: "1", ifsc: "HDFC1001234" } })).toBe(false);
  });
  it("a contact needs a name and an email or a phone on input; any number are allowed", () => {
    const input = (contacts: object[]) => SupplierInputSchema.safeParse({ ...base, contacts });
    expect(input([{ name: "A", phone: "1" }, { name: "B", email: "b@example.com" }, { name: "C", email: "c@example.com", role: "Accounts" }]).success).toBe(true);
    const bad = input([{ name: "A" }]);
    expect(bad.success ? [] : bad.error.issues[0].path).toEqual(["contacts", 0, "email"]);
    expect(input([{ name: "", email: "a@example.com" }]).success).toBe(false);
  });
  it("a stored supplier with a name-only contact still loads", () => expect(ok({}, [{ name: "A" }])).toBe(true));
});

describe("supplier locationId", () => {
  const base = { ...stamp, name: "Shree", kind: "factory", country: "India", currency: "INR", paymentTerms: "Net 30", status: "active", rating: 4, contacts: [{ name: "Ravi", email: "r@example.com" }] };
  it("is optional and accepted by the stored and input schemas", () => {
    expect(SupplierSchema.safeParse(base).success).toBe(true);
    expect(SupplierSchema.parse({ ...base, locationId: "loc-fact" }).locationId).toBe("loc-fact");
    expect(SupplierInputSchema.safeParse({ ...base, locationId: "loc-fact" }).success).toBe(true);
  });
});

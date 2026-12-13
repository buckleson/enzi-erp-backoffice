// S5.4 edges: a supplier's optional ledger place (locationId), in the stored and the input schema (from the diff and the AC only).
import { describe, expect, it } from "vitest";
import { SupplierInputSchema, SupplierSchema } from "./masters";

const stamp = { id: "x1", createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" };
const base = { ...stamp, name: "Shree", kind: "factory", country: "India", currency: "INR", paymentTerms: "Net 30", status: "active", rating: 4, contacts: [{ name: "Ravi", email: "r@example.com" }] };

describe("edge: supplier locationId", () => {
  it("a stored supplier saved before the field existed still loads, and keeps no locationId", () => {
    const r = SupplierSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.success && "locationId" in r.data).toBe(false);
  });

  it("an explicit undefined is the same as absent, in both schemas", () => {
    expect(SupplierSchema.safeParse({ ...base, locationId: undefined }).success).toBe(true);
    expect(SupplierInputSchema.safeParse({ ...base, locationId: undefined }).success).toBe(true);
  });

  it("is kept through the input schema too", () => {
    expect(SupplierInputSchema.parse({ ...base, locationId: "loc-fact" }).locationId).toBe("loc-fact");
  });

  it("an empty string is refused on locationId in both schemas (min 1), a 1-char id is accepted", () => {
    for (const schema of [SupplierSchema, SupplierInputSchema]) {
      const r = schema.safeParse({ ...base, locationId: "" });
      expect(r.success).toBe(false);
      expect(r.success ? [] : r.error.issues.map((i) => i.path.join("."))).toEqual(["locationId"]);
      expect(schema.safeParse({ ...base, locationId: "l" }).success).toBe(true);
    }
  });

  it("null and non-string values are refused", () => {
    for (const locationId of [null, 7, {}, ["loc-fact"]]) {
      expect(SupplierSchema.safeParse({ ...base, locationId }).success, JSON.stringify(locationId)).toBe(false);
      expect(SupplierInputSchema.safeParse({ ...base, locationId }).success, JSON.stringify(locationId)).toBe(false);
    }
  });
});

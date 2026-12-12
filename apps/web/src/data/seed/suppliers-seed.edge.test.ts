// S-G.2 edges: supplier seed addresses, GSTIN, PAN and bank.
import { SupplierSchema } from "@enzi/domain";
import { GSTIN_FORMAT } from "@enzi/domain/sales/gst";
import { describe, expect, it } from "vitest";
import seed from "./suppliers.json";

type Row = (typeof seed)[number] & {
  address?: { line1: string; city: string; state?: string; pin?: string; country: string };
  gstin?: string;
  pan?: string;
  bank?: { accountName: string; accountNo: string; ifsc: string };
};
const rows = seed as Row[];
const indian = rows.filter((s) => s.country === "India");
const foreign = rows.filter((s) => s.country !== "India");
// GST state codes for the states the seed uses.
const GST_STATE: Record<string, string> = { Gujarat: "24", "Tamil Nadu": "33", Maharashtra: "27" };

describe("supplier seed", () => {
  it("has 14 suppliers, 4 of them Indian", () => {
    expect(rows).toHaveLength(14);
    expect(indian.map((s) => s.id).sort()).toEqual(["sup-kavya", "sup-metro", "sup-packcraft", "sup-shree"]);
  });

  it("every supplier parses with the schema", () => {
    for (const s of rows) {
      const r = SupplierSchema.safeParse({ ...s, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
      expect(r.success, s.id).toBe(true);
    }
  });

  it.each(rows.map((s) => [s.id, s] as const))("%s has an address with line1, city and its own country", (_id, s) => {
    expect(s.address?.line1).toBeTruthy();
    expect(s.address?.city).toBeTruthy();
    expect(s.address?.country).toBe(s.country);
  });

  it.each(indian.map((s) => [s.id, s] as const))("%s: GSTIN format, state code matches the address state, PAN embedded", (_id, s) => {
    expect(s.gstin).toMatch(GSTIN_FORMAT);
    expect(s.address?.state && GST_STATE[s.address.state], `state ${s.address?.state}`).toBe(s.gstin!.slice(0, 2));
    expect(s.gstin!.slice(2, 12)).toBe(s.pan);
    expect(s.pan).toMatch(/^[A-Z]{5}\d{4}[A-Z]$/);
    expect(s.bank?.ifsc).toMatch(/^[A-Z]{4}0[A-Z0-9]{6}$/);
    expect(s.bank?.accountNo.length).toBeGreaterThanOrEqual(4);
    expect(s.address?.pin).toMatch(/^\d{6}$/);
  });

  it("GSTINs and PANs are unique", () => {
    expect(new Set(indian.map((s) => s.gstin)).size).toBe(4);
    expect(new Set(indian.map((s) => s.pan)).size).toBe(4);
  });

  it.each(foreign.map((s) => [s.id, s] as const))("%s (foreign) has no GSTIN, PAN or bank", (_id, s) => {
    expect(s.gstin).toBeUndefined();
    expect(s.pan).toBeUndefined();
    expect(s.bank).toBeUndefined();
  });

  it("every seed contact has an email or a phone", () => {
    for (const s of rows) for (const c of s.contacts as Array<{ email?: string; phone?: string }>) expect(Boolean(c.email?.trim() || c.phone?.trim()), s.id).toBe(true);
  });
});

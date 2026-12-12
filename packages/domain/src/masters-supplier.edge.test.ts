// S-G.2 edges: supplier address, contacts, bank and tax IDs (from the diff and the accepted spec).
import { describe, expect, it } from "vitest";
import { ContactInputSchema, ContactSchema, SupplierAddressSchema, SupplierBankSchema, SupplierInputSchema, SupplierSchema } from "./masters";

const stamp = { id: "x1", createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" };
const base = { ...stamp, name: "Shree", kind: "mill", country: "India", currency: "INR", paymentTerms: "Net 30", status: "active", rating: 4 };
const contact = { name: "Ravi", email: "r@example.com" };
const parse = (extra: object, contacts: object[] = [contact]) => SupplierSchema.safeParse({ ...base, contacts, ...extra });
const inputPaths = (extra: object, contacts: object[]) => {
  const r = SupplierInputSchema.safeParse({ ...base, contacts, ...extra });
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};
const ok = (extra: object, contacts?: object[]) => parse(extra, contacts).success;
const paths = (extra: object, contacts?: object[]) => {
  const r = parse(extra, contacts);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};
const bank = (patch: object = {}) => ({ accountName: "Shree Pvt Ltd", accountNo: "50200012345678", ifsc: "HDFC0001234", ...patch });
const address = (patch: object = {}) => ({ line1: "Plot 14", city: "Surat", country: "India", ...patch });

describe("GSTIN (format only)", () => {
  it("accepts a valid GSTIN", () => expect(ok({ gstin: "24AAAPS1234C1ZK" })).toBe(true));
  it.each([
    ["lower case", "24aaaps1234c1zk"],
    ["leading space", " 24AAAPS1234C1ZK"],
    ["trailing space", "24AAAPS1234C1ZK "],
    ["inner space", "24AAAPS 1234C1ZK"],
    ["14 chars", "24AAAPS1234C1Z"],
    ["16 chars", "24AAAPS1234C1ZKK"],
    ["14th char not Z", "24AAAPS1234C1YK"],
    ["13th char 0", "24AAAPS1234C0ZK"],
    ["state code letters", "GJAAAPS1234C1ZK"],
    ["empty string", ""],
  ])("refuses %s", (_l, gstin) => {
    expect(ok({ gstin })).toBe(false);
    expect(paths({ gstin })).toContain("gstin");
  });
  it("a wrong check digit still passes: only the format is checked", () => {
    expect(ok({ gstin: "24AAAPS1234C1Z9" })).toBe(true);
    expect(ok({ gstin: "24AAAPS1234C1ZA" })).toBe(true);
  });
});

describe("PAN", () => {
  it("accepts a valid PAN", () => expect(ok({ pan: "AAAPS1234C" })).toBe(true));
  it.each([
    ["lower case", "aaaps1234c"],
    ["9 chars", "AAAPS1234"],
    ["11 chars", "AAAPS1234CC"],
    ["digit where a letter goes", "AAAP51234C"],
    ["letter where a digit goes", "AAAPSI234C"],
    ["spaces", " AAAPS1234C"],
    ["empty string", ""],
  ])("refuses %s", (_l, pan) => {
    expect(ok({ pan })).toBe(false);
    expect(paths({ pan })).toContain("pan");
  });
});

describe("IFSC and bank", () => {
  it("accepts a valid IFSC; the last six may mix letters and digits", () => {
    expect(SupplierBankSchema.safeParse(bank()).success).toBe(true);
    expect(SupplierBankSchema.safeParse(bank({ ifsc: "SBIN0ABC123" })).success).toBe(true);
  });
  it.each([
    ["lower case", "hdfc0001234"],
    ["5th char 1", "HDFC1001234"],
    ["5th char letter O", "HDFCO001234"],
    ["10 chars", "HDFC000123"],
    ["12 chars", "HDFC00012345"],
    ["digit in bank code", "HDF10001234"],
    ["empty", ""],
  ])("refuses IFSC with %s", (_l, ifsc) => {
    expect(ok({ bank: bank({ ifsc }) })).toBe(false);
    expect(paths({ bank: bank({ ifsc }) })).toContain("bank.ifsc");
  });
  it("needs an account name and number", () => {
    expect(paths({ bank: bank({ accountName: "" }) })).toContain("bank.accountName");
    expect(paths({ bank: bank({ accountNo: "" }) })).toContain("bank.accountNo");
  });
  it("a short account number (under 4 digits) is accepted by the schema", () => {
    expect(ok({ bank: bank({ accountNo: "12" }) })).toBe(true);
  });
});

describe("foreign suppliers", () => {
  it("need no address, GSTIN, PAN or bank", () => {
    expect(ok({ country: "Italy", currency: "EUR" })).toBe(true);
  });
  it("may have an address without a state or PIN", () => {
    expect(ok({ country: "Turkey", currency: "USD", address: address({ country: "Turkey" }) })).toBe(true);
  });
});

describe("contacts", () => {
  it("an empty list is allowed (zero contacts)", () => expect(ok({}, [])).toBe(true));
  it("a contact with only a phone is allowed", () => expect(ContactSchema.safeParse({ name: "A", phone: "+91 98" }).success).toBe(true));
  it("role is optional and kept", () => {
    const r = ContactSchema.safeParse({ name: "A", email: "a@x.com", role: "Accounts" });
    expect(r.success && r.data.role).toBe("Accounts");
  });
  it("a name-only contact: stored schema accepts it (old data loads), input schema refuses it on email", () => {
    expect(ok({}, [{ name: "Ravi" }])).toBe(true);
    expect(inputPaths({}, [{ name: "Ravi" }])).toEqual(["contacts.0.email"]);
    const r = ContactInputSchema.safeParse({ name: "Ravi" });
    expect(r.success ? "" : r.error.issues[0].message).toBe("Enter an email or a phone number");
  });
  it("the input schema accepts a phone-only or email-only contact", () => {
    expect(inputPaths({}, [{ name: "A", phone: "1" }, contact])).toEqual([]);
  });
  it.each([
    ["whitespace-only email", { name: "A", email: "   " }],
    ["whitespace-only phone", { name: "A", phone: " \t " }],
    ["empty email and phone", { name: "A", email: "", phone: "" }],
  ])("%s: input schema refuses it on contacts.1.email, stored schema accepts it", (_l, c) => {
    expect(inputPaths({}, [contact, c])).toEqual(["contacts.1.email"]);
    expect(ok({}, [contact, c])).toBe(true);
  });
  it("an empty name is refused with the error on name", () => {
    expect(paths({}, [{ name: "", email: "a@x.com" }])).toContain("contacts.0.name");
  });
  it("refuses null input", () => {
    expect(ContactSchema.safeParse(null).success).toBe(false);
    expect(ok({}, [null as unknown as object])).toBe(false);
  });
});

describe("address", () => {
  it("a full address is accepted", () => {
    expect(SupplierAddressSchema.safeParse(address({ line2: "Sachin GIDC", state: "Gujarat", pin: "394230" })).success).toBe(true);
  });
  it("line1 without a city is refused (recorded: partial addresses are not saved)", () => {
    expect(paths({ address: address({ city: "" }) })).toEqual(["address.city"]);
  });
  it("a city without line1 is refused", () => {
    expect(paths({ address: address({ line1: "" }) })).toEqual(["address.line1"]);
  });
  it("an address needs a country", () => {
    expect(paths({ address: address({ country: "" }) })).toEqual(["address.country"]);
  });
  it("no address at all is accepted (undefined clears it)", () => {
    expect(ok({ address: undefined })).toBe(true);
  });
});

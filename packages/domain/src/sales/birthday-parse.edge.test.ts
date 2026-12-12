import { describe, expect, it } from "vitest";
import { DEMO_OTP, MemberSchema, enrol, inBirthdayMonth, parseBirthday, type Customer } from "./customer";

const BOTH = "Give both the day and the month of the birthday.";
const NO_DAY = "That day does not exist in that month.";
const guest = (): Customer => ({ id: "c1", phone: "+919820012345", addresses: [] });
const input = { via: "store" as const, consent: { whatsapp: false, email: false }, preferredChannel: "whatsapp" as const, memberCount: 9999, now: new Date(2026, 11, 13) };

describe("parseBirthday: real dates only", () => {
  it.each([
    ["31", "4"],
    ["31", "6"],
    ["31", "9"],
    ["31", "11"],
    ["30", "2"],
    ["31", "2"],
  ])("refuses %s/%s (day past the end of the month)", (d, m) => {
    expect(parseBirthday(d, m)).toEqual({ ok: false, error: NO_DAY });
  });

  it.each([
    ["29", "2", "02-29"],
    ["28", "2", "02-28"],
    ["30", "4", "04-30"],
    ["31", "1", "01-31"],
    ["31", "12", "12-31"],
    ["1", "1", "01-01"],
    ["05", "03", "03-05"],
    [" 7 ", " 8 ", "08-07"],
  ])("accepts %s/%s as %s", (d, m, out) => {
    expect(parseBirthday(d, m)).toEqual({ ok: true, birthday: out });
  });

  it.each([
    ["5", "0"],
    ["5", "00"],
    ["5", "13"],
    ["0", "5"],
    ["32", "1"],
    ["-1", "5"],
    ["5", "-1"],
    ["1.5", "5"],
    ["5", "1.5"],
    ["abc", "5"],
    ["5", "May"],
    ["100", "1"],
    ["1e1", "5"],
    ["0x1f", "1"],
    ["5", "1e1"],
    ["5", "0x3"],
    ["+5", "5"],
    ["005", "5"],
  ])("refuses day %s, month %s", (d, m) => {
    expect(parseBirthday(d, m)).toEqual({ ok: false, error: NO_DAY });
  });

  it("the value it returns always passes the stored-member schema", () => {
    for (let m = 1; m <= 12; m++)
      for (let d = 1; d <= 31; d++) {
        const r = parseBirthday(String(d), String(m));
        if (r.ok) expect(MemberSchema.shape.birthday.safeParse(r.birthday).success).toBe(true);
      }
  });

  it("counts exactly 366 valid days in a year (29 Feb included)", () => {
    let n = 0;
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) if (parseBirthday(String(d), String(m)).ok) n++;
    expect(n).toBe(366);
  });
});

describe("parseBirthday: one of day/month alone", () => {
  it("both blank (or whitespace) is no birthday, with no birthday key", () => {
    expect(parseBirthday("", "")).toEqual({ ok: true });
    expect(parseBirthday("  ", " ")).toEqual({ ok: true });
    expect("birthday" in (parseBirthday("", "") as object)).toBe(false);
  });
  it("a blank day with a month is refused with the 'both' message", () => {
    expect(parseBirthday("", "3")).toEqual({ ok: false, error: BOTH });
    expect(parseBirthday("   ", "12")).toEqual({ ok: false, error: BOTH });
  });
  it("a day with a blank month is refused with the 'both' message", () => {
    expect(parseBirthday("12", "")).toEqual({ ok: false, error: BOTH });
    // even a day that could never exist gets the 'both' message first
    expect(parseBirthday("40", "")).toEqual({ ok: false, error: BOTH });
  });
});

describe("inBirthdayMonth", () => {
  it("first and last day of the month count; the day either side does not", () => {
    expect(inBirthdayMonth("12-31", "2026-12-01")).toBe(true);
    expect(inBirthdayMonth("12-01", "2026-12-31")).toBe(true);
    expect(inBirthdayMonth("12-01", "2026-11-30")).toBe(false);
    expect(inBirthdayMonth("12-31", "2027-01-01")).toBe(false);
  });
  it("29 Feb in a non-leap February is active the whole month (recorded behaviour)", () => {
    expect(inBirthdayMonth("02-29", "2027-02-01")).toBe(true);
    expect(inBirthdayMonth("02-29", "2027-02-28")).toBe(true);
    expect(inBirthdayMonth("02-29", "2027-03-01")).toBe(false);
    expect(inBirthdayMonth("02-29", "2028-02-29")).toBe(true);
  });
  it("no birthday or an empty one is never active", () => {
    expect(inBirthdayMonth(undefined, "2026-12-13")).toBe(false);
    expect(inBirthdayMonth("", "2026-12-13")).toBe(false);
  });
  it("month 01 does not match October/November (string compare, not prefix)", () => {
    expect(inBirthdayMonth("01-15", "2026-10-15")).toBe(false);
    expect(inBirthdayMonth("01-15", "2026-11-15")).toBe(false);
    expect(inBirthdayMonth("10-15", "2026-01-15")).toBe(false);
  });
});

describe("enrol with a birthday", () => {
  it("no birthday leaves no key on the member", () => {
    const r = enrol(guest(), DEMO_OTP, input);
    expect(r.ok && "birthday" in r.customer.member!).toBe(false);
  });
  it("an empty-string birthday is treated as none", () => {
    const r = enrol(guest(), DEMO_OTP, { ...input, birthday: "" });
    expect(r.ok && "birthday" in r.customer.member!).toBe(false);
  });
  it("29 Feb is kept and the member passes the schema", () => {
    const r = enrol(guest(), DEMO_OTP, { ...input, birthday: "02-29" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.customer.member?.birthday).toBe("02-29");
      expect(MemberSchema.safeParse(r.customer.member).success).toBe(true);
    }
  });
  it("a wrong OTP enrols nobody even with a birthday", () => {
    expect(enrol(guest(), "000000", { ...input, birthday: "03-09" }).ok).toBe(false);
  });
});

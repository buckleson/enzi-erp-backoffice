import { describe, expect, it } from "vitest";
import { isoDayMs } from "./dates";

const msg = "Give the received date as YYYY-MM-DD.";

describe("isoDayMs", () => {
  it("returns UTC midnight of a real date", () => {
    expect(isoDayMs("2026-12-15")).toBe(Date.UTC(2026, 11, 15));
    expect(isoDayMs("2026-01-01")).toBe(Date.UTC(2026, 0, 1));
  });
  it("accepts 29 Feb in a leap year, refuses it otherwise", () => {
    expect(isoDayMs("2028-02-29")).toBe(Date.UTC(2028, 1, 29));
    expect(() => isoDayMs("2026-02-29")).toThrow(msg);
  });
  it("2000 is a leap year, 2100 is not", () => {
    expect(isoDayMs("2000-02-29")).toBe(Date.UTC(2000, 1, 29));
    expect(() => isoDayMs("2100-02-29")).toThrow(msg);
  });
  it.each(["2026-02-30", "2026-04-31", "2026-06-31", "2026-13-01", "2026-00-10", "2026-12-00", "2026-12-32"])("refuses impossible %s", (d) => {
    expect(() => isoDayMs(d)).toThrow(msg);
  });
  it.each(["2026-01-31", "2026-04-30", "2026-12-31"])("accepts last day of month %s", (d) => {
    expect(Number.isFinite(isoDayMs(d))).toBe(true);
  });
  it("leading zeros are required", () => {
    expect(isoDayMs("2026-03-05")).toBe(Date.UTC(2026, 2, 5));
    for (const d of ["2026-3-05", "2026-03-5", "2026-3-5", "226-03-05", "02026-03-05", "2026-003-05"]) expect(() => isoDayMs(d)).toThrow(msg);
  });
  it("refuses years 0000-0099 (Date.UTC maps them to 19xx; recorded behaviour)", () => {
    expect(() => isoDayMs("0000-01-01")).toThrow(msg);
    expect(() => isoDayMs("0099-12-31")).toThrow(msg);
    expect(isoDayMs("0100-01-01")).toBe(Date.UTC(100, 0, 1));
  });
  it.each(["", " ", "2026-12-15T00:00:00Z", "2026-12-15 ", " 2026-12-15", "2026/12/15", "15-12-2026", "abcd-ef-gh", "２０２６-12-15"])("refuses %j", (d) => {
    expect(() => isoDayMs(d)).toThrow(msg);
  });
  it("does not depend on the local time zone (TZ Asia/Kolkata)", () => {
    expect(new Date(isoDayMs("2026-12-15")).toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
});

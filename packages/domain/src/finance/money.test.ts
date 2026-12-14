import { describe, expect, it } from "vitest";
import { allocateUnits, convertUnits, formatMinor, fromMinor, fxDifference, rateOn, toMinor } from "./money";

describe("minor units", () => {
  it("round-trips every ledger currency", () => {
    for (const c of ["INR", "SGD", "USD", "EUR", "CNY"]) {
      expect(toMinor(12.34, c)).toBe(1234);
      expect(fromMinor(1234, c)).toBe(12.34);
    }
  });
  it("rounds half away from zero without float drift", () => {
    expect(toMinor(1.005, "USD")).toBe(101);
    expect(toMinor(-1.005, "USD")).toBe(-101);
    expect(toMinor(-0.001, "USD")).toBe(0);
    expect(Object.is(toMinor(-0.001, "USD"), -0)).toBe(false);
  });
  it("formats with sign and padding", () => {
    expect(formatMinor(5, "INR")).toBe("0.05");
    expect(formatMinor(-123450, "INR")).toBe("-1234.50");
    expect(formatMinor(0, "SGD")).toBe("0.00");
  });
  it("refuses unknown currency and unsafe values", () => {
    expect(() => toMinor(1, "JPY")).toThrow(/Unknown currency/);
    expect(() => toMinor(NaN, "INR")).toThrow(/finite/);
    expect(() => toMinor(Infinity, "INR")).toThrow();
    expect(() => toMinor(1e20, "INR")).toThrow(/safe/);
    expect(() => fromMinor(1.5, "INR")).toThrow(/safe/);
    expect(() => formatMinor(2 ** 53, "INR")).toThrow(/safe/);
  });
});

describe("convertUnits", () => {
  it("rounds half away from zero", () => {
    expect(convertUnits(5, 0.5)).toBe(3);
    expect(convertUnits(-5, 0.5)).toBe(-3);
    expect(convertUnits(100, 83.6)).toBe(8360);
  });
  it("refuses a bad rate", () => {
    expect(() => convertUnits(1, 0)).toThrow();
    expect(() => convertUnits(1, NaN)).toThrow();
  });
});

describe("allocateUnits", () => {
  it("sums exactly by largest remainder", () => {
    expect(allocateUnits([1, 1, 1], 100)).toEqual([34, 33, 33]);
    expect(allocateUnits([1, 2, 3], 10).reduce((a, b) => a + b, 0)).toBe(10);
  });
  it("allows zero weights and negative totals", () => {
    expect(allocateUnits([0, 1, 0], 7)).toEqual([0, 7, 0]);
    expect(allocateUnits([1, 1], -3)).toEqual([-2, -1]);
  });
  it("refuses all-zero or bad weights", () => {
    expect(() => allocateUnits([0, 0], 5)).toThrow(/zero/);
    expect(() => allocateUnits([-1, 2], 5)).toThrow();
  });
});

describe("fxDifference", () => {
  it("is signed pay value less booked value", () => {
    expect(fxDifference(100000, 83.4, 83.6)).toBe(20000);
    expect(fxDifference(100000, 83.6, 83.4)).toBe(-20000);
    expect(fxDifference(100000, 83.4, 83.4)).toBe(0);
  });
});

describe("rateOn", () => {
  const rates = [
    { from: "USD", to: "INR", date: "2026-11-01", rate: 83 },
    { from: "USD", to: "INR", date: "2026-12-01", rate: 84 },
    { from: "SGD", to: "INR", date: "2026-11-01", rate: 62.5 },
  ];
  it("same currency is 1", () => expect(rateOn([], "INR", "INR", "2026-11-01")).toBe(1));
  it("takes the latest direct rate on or before the date", () => {
    expect(rateOn(rates, "USD", "INR", "2026-11-30")).toBe(83);
    expect(rateOn(rates, "USD", "INR", "2026-12-01")).toBe(84);
    expect(rateOn(rates, "USD", "INR", "2026-10-31")).toBeUndefined();
  });
  it("falls back to the inverse of the reverse rate", () => {
    expect(rateOn(rates, "INR", "USD", "2026-12-05")).toBe(1 / 84);
  });
  it("makes no cross rates", () => expect(rateOn(rates, "USD", "SGD", "2026-12-01")).toBeUndefined());
});

import { describe, expect, it } from "vitest";
import { allocateUnits, convertUnits, formatMinor, fromMinor, fxDifference, rateOn, toMinor, type RateRow } from "./money";

const CCYS = ["INR", "SGD", "USD", "EUR", "CNY"] as const;
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

describe("toMinor edges (AC1)", () => {
  it("survives classic float traps", () => {
    expect(toMinor(0.1 + 0.2, "USD")).toBe(30);
    expect(toMinor(2.675, "USD")).toBe(268);
    expect(toMinor(-2.675, "USD")).toBe(-268);
    expect(toMinor(1.115, "INR")).toBe(112);
    expect(toMinor(8.345, "SGD")).toBe(835);
  });
  it("rounds exact halves away from zero on both signs", () => {
    expect(toMinor(0.005, "EUR")).toBe(1);
    expect(toMinor(-0.005, "EUR")).toBe(-1);
    expect(toMinor(0.0049, "EUR")).toBe(0);
    expect(toMinor(-0.0049, "EUR")).toBe(0);
  });
  it("never returns -0", () => {
    expect(Object.is(toMinor(-0, "USD"), 0)).toBe(true);
    expect(Object.is(toMinor(-0.004, "CNY"), 0)).toBe(true);
  });
  it("treats tiny amounts written in exponent form as zero", () => {
    // String(1e-7) is "1e-7"; a naive `${x}e2` becomes NaN.
    expect(toMinor(1e-7, "USD")).toBe(0);
    expect(toMinor(-1e-7, "USD")).toBe(0);
  });
  it("accepts amounts up to the safe-integer boundary and refuses beyond", () => {
    expect(Number.isSafeInteger(toMinor(Number.MAX_SAFE_INTEGER / 100, "USD"))).toBe(true);
    expect(toMinor(1e13, "USD")).toBe(1e15);
    expect(() => toMinor(1e15, "USD")).toThrow();
    expect(() => toMinor(-1e15, "USD")).toThrow();
    expect(() => toMinor(1e21, "USD")).toThrow();
  });
  it("refuses non-finite amounts", () => {
    for (const x of [NaN, Infinity, -Infinity]) expect(() => toMinor(x, "INR")).toThrow();
  });
  it("refuses unknown or wrong-case currencies", () => {
    for (const c of ["", "XYZ", "usd", "GBP", "JPY", "toString", "__proto__"]) expect(() => toMinor(1, c)).toThrow();
  });
});

describe("fromMinor edges (AC1)", () => {
  it("converts zero, negatives and single units", () => {
    for (const c of CCYS) {
      expect(fromMinor(0, c)).toBe(0);
      expect(fromMinor(1, c)).toBe(0.01);
      expect(fromMinor(-1, c)).toBe(-0.01);
      expect(fromMinor(-123450, c)).toBe(-1234.5);
    }
  });
  it("accepts MAX_SAFE_INTEGER and refuses beyond", () => {
    expect(fromMinor(Number.MAX_SAFE_INTEGER, "USD")).toBe(90071992547409.91);
    expect(() => fromMinor(Number.MAX_SAFE_INTEGER + 1, "USD")).toThrow();
    expect(() => fromMinor(Number.MIN_SAFE_INTEGER - 1, "USD")).toThrow();
  });
  it("refuses fractional, non-finite units and unknown currency", () => {
    for (const x of [0.5, NaN, Infinity, -Infinity]) expect(() => fromMinor(x, "USD")).toThrow();
    expect(() => fromMinor(1, "XYZ")).toThrow();
  });
  it("round-trips toMinor for awkward values", () => {
    const cases: Array<[number, number]> = [[0.01, 0.01], [0.1, 0.1], [0.29, 0.29], [1.005, 1.01], [2.675, 2.68], [99999.99, 99999.99], [-0.07, -0.07]];
    for (const [x, back] of cases) expect(fromMinor(toMinor(x, "USD"), "USD")).toBe(back);
  });
});

describe("formatMinor edges (AC1)", () => {
  it("formats each currency with two decimals, including negatives", () => {
    for (const c of CCYS) {
      expect(formatMinor(0, c)).toBe("0.00");
      expect(formatMinor(1, c)).toBe("0.01");
      expect(formatMinor(-1, c)).toBe("-0.01");
      expect(formatMinor(10, c)).toBe("0.10");
      expect(formatMinor(-99, c)).toBe("-0.99");
      expect(formatMinor(100, c)).toBe("1.00");
      expect(formatMinor(-100, c)).toBe("-1.00");
      expect(formatMinor(123456789, c)).toBe("1234567.89");
    }
  });
  it("prints -0 without a sign", () => expect(formatMinor(-0, "USD")).toBe("0.00"));
  it("formats the safe-integer extremes exactly", () => {
    expect(formatMinor(Number.MAX_SAFE_INTEGER, "INR")).toBe("90071992547409.91");
    expect(formatMinor(Number.MIN_SAFE_INTEGER, "INR")).toBe("-90071992547409.91");
  });
  it("refuses fractional, unsafe, non-finite units and unknown currency", () => {
    for (const x of [1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) expect(() => formatMinor(x, "USD")).toThrow();
    expect(() => formatMinor(1, "XYZ")).toThrow();
  });
});

describe("convertUnits edges (AC2)", () => {
  it("rounds exact halves away from zero for both signs", () => {
    expect(convertUnits(5, 0.5)).toBe(3);
    expect(convertUnits(-5, 0.5)).toBe(-3);
    expect(convertUnits(1, 2.5)).toBe(3);
    expect(convertUnits(-1, 2.5)).toBe(-3);
    expect(convertUnits(3, 0.5)).toBe(2);
    expect(convertUnits(-3, 0.5)).toBe(-2);
  });
  it("rounds decimal halves hidden by float drift (seed rate 90.1)", () => {
    // 45 x 90.1 = 4054.5 exactly in decimal, 4054.4999999999995 in float.
    expect(convertUnits(45, 90.1)).toBe(4055);
    expect(convertUnits(-45, 90.1)).toBe(-4055);
  });
  it("returns 0, never -0, for zero or tiny negatives", () => {
    expect(Object.is(convertUnits(0, 83.2), 0)).toBe(true);
    expect(Object.is(convertUnits(-0, 83.2), 0)).toBe(true);
    expect(Object.is(convertUnits(-1, 0.4), 0)).toBe(true);
  });
  it("refuses zero, negative or non-finite rates", () => {
    for (const r of [0, -0, -1, NaN, Infinity, -Infinity]) expect(() => convertUnits(100, r)).toThrow();
  });
  it("refuses unsafe or fractional units and overflowing results", () => {
    expect(() => convertUnits(1.5, 1)).toThrow();
    expect(() => convertUnits(Number.MAX_SAFE_INTEGER + 1, 1)).toThrow();
    expect(() => convertUnits(Number.MAX_SAFE_INTEGER, 2)).toThrow();
    expect(convertUnits(Number.MAX_SAFE_INTEGER, 1)).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("allocateUnits edges (AC2)", () => {
  it("total 0 gives all zeros (no -0)", () => {
    const r = allocateUnits([1, 2, 3], 0);
    expect(r).toEqual([0, 0, 0]);
    expect(r.every((x) => Object.is(x, 0))).toBe(true);
  });
  it("1 unit over 3 equal parts goes to the first (ties to the earlier part)", () => {
    expect(allocateUnits([1, 1, 1], 1)).toEqual([1, 0, 0]);
    expect(allocateUnits([1, 1, 1], 2)).toEqual([1, 1, 0]);
    expect(allocateUnits([1, 1, 1], 10)).toEqual([4, 3, 3]);
  });
  it("largest remainder wins over position", () => {
    // 10 over [1,2]: 3.33 / 6.67 -> remainder favours the second
    expect(allocateUnits([1, 2], 10)).toEqual([3, 7]);
    expect(allocateUnits([2, 1], 10)).toEqual([7, 3]);
  });
  it("negative total mirrors the positive split and sums exactly", () => {
    expect(allocateUnits([1, 1, 1], -10)).toEqual([-4, -3, -3]);
    expect(allocateUnits([1, 1, 1], -1)).toEqual([-1, 0, 0]);
    const r = allocateUnits([0, 1, 1], -1);
    expect(r).toEqual([0, -1, 0]);
    expect(Object.is(r[0], 0)).toBe(true);
  });
  it("zero weights get nothing, even with remainders", () => {
    expect(allocateUnits([0, 1, 0, 1, 0], 3)).toEqual([0, 2, 0, 1, 0]);
    expect(allocateUnits([0, 5], 7)).toEqual([0, 7]);
  });
  it("single part takes everything", () => expect(allocateUnits([9], 12345)).toEqual([12345]));
  it("refuses all-zero and empty weights", () => {
    expect(() => allocateUnits([0, 0, 0], 10)).toThrow();
    expect(() => allocateUnits([0], 0)).toThrow();
    expect(() => allocateUnits([], 10)).toThrow();
  });
  it("refuses negative, fractional, non-finite weights and unsafe totals", () => {
    for (const w of [-1, 0.5, NaN, Infinity]) expect(() => allocateUnits([1, w], 10)).toThrow();
    expect(() => allocateUnits([1, 1], 1.5)).toThrow();
    expect(() => allocateUnits([1, 1], Number.MAX_SAFE_INTEGER + 1)).toThrow();
  });
  it("many parts: exact sum, each within one unit of its share", () => {
    const parts = Array.from({ length: 997 }, (_, i) => (i * 37) % 101);
    for (const total of [1, 996, 1000003, -123457]) {
      const r = allocateUnits(parts, total);
      expect(sum(r)).toBe(total);
      const w = sum(parts);
      r.forEach((x, i) => expect(Math.abs(x - (total * parts[i]!) / w)).toBeLessThan(1));
    }
  });
  it("huge totals with small weights still sum exactly", () => {
    for (const total of [Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 1e15 + 1]) {
      expect(sum(allocateUnits([3, 3, 1], total))).toBe(total);
      expect(sum(allocateUnits([999, 1], total))).toBe(total);
    }
  });
  it("huge totals with large weights still sum exactly", () => {
    // total * weight exceeds 2^53 here, so remainder maths must not drift.
    const r = allocateUnits([654628, 345891, 7], 8061116223145749);
    expect(sum(r)).toBe(8061116223145749);
  });
});

describe("fxDifference edges (AC3)", () => {
  it("positive when paid at a higher rate, negative when lower, zero when equal", () => {
    expect(fxDifference(10000, 83.2, 83.6)).toBe(4000);
    expect(fxDifference(10000, 83.6, 83.2)).toBe(-4000);
    expect(fxDifference(10000, 83.2, 83.2)).toBe(0);
  });
  it("flips sign for negative foreign units (refunds / credit notes)", () => {
    expect(fxDifference(-10000, 83.2, 83.6)).toBe(-4000);
    expect(fxDifference(-10000, 83.6, 83.2)).toBe(4000);
  });
  it("zero foreign units gives 0, not -0", () => expect(Object.is(fxDifference(0, 1.33, 1.35), 0)).toBe(true));
  it("is the difference of the two rounded conversions", () => {
    const u = 12345;
    expect(fxDifference(u, 1.33, 1.35)).toBe(convertUnits(u, 1.35) - convertUnits(u, 1.33));
  });
  it("refuses bad rates and units", () => {
    expect(() => fxDifference(100, 0, 1)).toThrow();
    expect(() => fxDifference(100, 1, -1)).toThrow();
    expect(() => fxDifference(1.5, 1, 1)).toThrow();
  });
});

describe("rateOn edges (AC4)", () => {
  const row = (from: string, to: string, date: string, rate: number): RateRow => ({ from, to, date, rate });
  const rates: RateRow[] = [
    row("USD", "INR", "2026-12-01", 83.4),
    row("USD", "INR", "2026-12-08", 83.6),
    row("INR", "SGD", "2026-12-05", 0.016),
    row("USD", "SGD", "2026-12-01", 1.34),
  ];
  it("same currency is 1, even with no rates or an unknown code", () => {
    expect(rateOn([], "INR", "INR", "2000-01-01")).toBe(1);
    expect(rateOn([], "XYZ", "XYZ", "2026-12-01")).toBe(1);
  });
  it("undefined before the first rate", () => expect(rateOn(rates, "USD", "INR", "2026-11-30")).toBeUndefined());
  it("a rate dated exactly on the date applies", () => {
    expect(rateOn(rates, "USD", "INR", "2026-12-01")).toBe(83.4);
    expect(rateOn(rates, "USD", "INR", "2026-12-08")).toBe(83.6);
  });
  it("latest on or before the date, whatever the input order", () => {
    expect(rateOn(rates, "USD", "INR", "2026-12-07")).toBe(83.4);
    expect(rateOn([...rates].reverse(), "USD", "INR", "2026-12-31")).toBe(83.6);
  });
  it("inverse of the reverse rate when no direct rate, unrounded", () => {
    expect(rateOn(rates, "SGD", "INR", "2026-12-05")).toBe(1 / 0.016);
    expect(rateOn(rates, "SGD", "INR", "2026-12-04")).toBeUndefined();
  });
  it("direct rate is preferred even when a newer reverse rate exists", () => {
    const r = [row("USD", "INR", "2026-12-01", 83.4), row("INR", "USD", "2026-12-10", 0.0125)];
    expect(rateOn(r, "USD", "INR", "2026-12-15")).toBe(83.4);
  });
  it("same-date duplicates: the first row in input order wins", () => {
    const r = [row("USD", "INR", "2026-12-01", 83.4), row("USD", "INR", "2026-12-01", 99)];
    expect(rateOn(r, "USD", "INR", "2026-12-01")).toBe(83.4);
    expect(rateOn([...r].reverse(), "USD", "INR", "2026-12-01")).toBe(99);
  });
  it("no cross rates: USD->EUR via INR is undefined", () => {
    const r = [row("USD", "INR", "2026-12-01", 83.4), row("EUR", "INR", "2026-12-01", 90.1)];
    expect(rateOn(r, "USD", "EUR", "2026-12-31")).toBeUndefined();
    expect(rateOn(r, "EUR", "USD", "2026-12-31")).toBeUndefined();
  });
  it("unknown currencies and empty rates give undefined", () => {
    expect(rateOn(rates, "XYZ", "INR", "2026-12-31")).toBeUndefined();
    expect(rateOn([], "USD", "INR", "2026-12-31")).toBeUndefined();
  });
});

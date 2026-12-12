import { describe, expect, it } from "vitest";
import { earlyAccessFrom, onSaleFor } from "./style";

describe("earlyAccessFrom: launch minus 2 calendar days", () => {
  it.each([
    ["2026-12-20", "2026-12-18"],
    ["2027-01-01", "2026-12-30"],
    ["2027-01-02", "2026-12-31"],
    ["2027-03-01", "2027-02-27"],
    ["2027-03-02", "2027-02-28"],
    ["2028-03-01", "2028-02-28"],
    ["2028-03-02", "2028-02-29"],
    ["2026-05-01", "2026-04-29"],
    ["2026-12-03", "2026-12-01"],
  ])("%s -> %s", (launch, from) => {
    expect(earlyAccessFrom(launch)).toBe(from);
  });
  it("always returns a YYYY-MM-DD string", () => {
    expect(earlyAccessFrom("2026-10-01")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("onSaleFor around the launch", () => {
  const s = { launchOn: "2026-12-20" };
  it("a member: launch-3 refused, launch-2 allowed, launch-1 allowed, launch allowed", () => {
    expect(onSaleFor(s, { member: true }, "2026-12-17")).toBe(false);
    expect(onSaleFor(s, { member: true }, "2026-12-18")).toBe(true);
    expect(onSaleFor(s, { member: true }, "2026-12-19")).toBe(true);
    expect(onSaleFor(s, { member: true }, "2026-12-20")).toBe(true);
  });
  it("a non-member: launch-1 refused, launch allowed", () => {
    expect(onSaleFor(s, { member: false }, "2026-12-18")).toBe(false);
    expect(onSaleFor(s, { member: false }, "2026-12-19")).toBe(false);
    expect(onSaleFor(s, { member: false }, "2026-12-20")).toBe(true);
  });
  it("a launch date in the past is on sale for everyone", () => {
    expect(onSaleFor({ launchOn: "2025-01-01" }, { member: false }, "2026-12-13")).toBe(true);
    expect(onSaleFor({ launchOn: "2025-01-01" }, { member: true }, "2026-12-13")).toBe(true);
  });
  it("no launch date (or an empty one) is always on sale", () => {
    expect(onSaleFor({}, { member: false }, "2000-01-01")).toBe(true);
    expect(onSaleFor({ launchOn: undefined }, { member: true }, "2000-01-01")).toBe(true);
  });
  it("member early access crosses a year end", () => {
    const ny = { launchOn: "2027-01-01" };
    expect(onSaleFor(ny, { member: true }, "2026-12-29")).toBe(false);
    expect(onSaleFor(ny, { member: true }, "2026-12-30")).toBe(true);
    expect(onSaleFor(ny, { member: false }, "2026-12-31")).toBe(false);
  });
});

// S-G.13 edges: absoluteLink — the full address a message carries: origin + NEXT_PUBLIC_BASE_PATH (GitHub Pages) + the
// in-app path with the exported site's trailing slash; the current page never matters.
import { afterEach, describe, expect, it, vi } from "vitest";
import { absoluteLink, recordHref } from "./links";

const PAGES = "/enzi-erp-backoffice";
const O = window.location.origin;
const pages = () => vi.stubEnv("NEXT_PUBLIC_BASE_PATH", PAGES);
const local = () => vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("absoluteLink", () => {
  it("on Pages keeps the basePath and adds the trailing slash before the query", () => {
    pages();
    expect(absoluteLink(recordHref("sales", "sale-1"))).toBe(`${O}${PAGES}/selling/sales/view/?id=sale-1`);
  });

  it("without a basePath (local dev) gives origin + path", () => {
    local();
    expect(absoluteLink(recordHref("sales", "sale-1"))).toBe(`${O}/selling/sales/view/?id=sale-1`);
  });

  it("with the variable unset it behaves like no basePath", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", undefined as unknown as string);
    expect(absoluteLink(recordHref("sales", "sale-1"))).toBe(`${O}/selling/sales/view/?id=sale-1`);
  });

  it.each(["/", `${PAGES}/`, `${PAGES}/selling/till/`, `${PAGES}/stock/styles/`, `${PAGES}/buying/purchase-orders/view/?id=po1`, "/warehouse/arrivals/", "/selling/till/"])(
    "a link built from any page in any area (%s) keeps the basePath",
    (page) => {
      pages();
      window.history.replaceState(null, "", page);
      expect(absoluteLink(recordHref("sales", "sale-1"))).toBe(`${O}${PAGES}/selling/sales/view/?id=sale-1`);
      expect(absoluteLink("/stock/sku/view?id=k1")).toBe(`${O}${PAGES}/stock/sku/view/?id=k1`);
    },
  );

  it("the root path on Pages points at the site root, not the host root", () => {
    pages();
    expect(absoluteLink("/")).toBe(`${O}${PAGES}/`);
  });

  it("the root path without a basePath is the origin with a slash", () => {
    local();
    expect(absoluteLink("/")).toBe(`${O}/`);
  });

  it("an encoded id stays encoded and its ? / & / space / # do not move the trailing slash", () => {
    pages();
    const id = "sale ?a&b/c#d";
    expect(absoluteLink(recordHref("sales", id))).toBe(`${O}${PAGES}/selling/sales/view/?id=${encodeURIComponent(id)}`);
  });

  it("a path that already has the trailing slash is not doubled", () => {
    pages();
    expect(absoluteLink("/selling/sales/view/?id=sale-1")).toBe(`${O}${PAGES}/selling/sales/view/?id=sale-1`);
  });

  it("the whole query is preserved, in order", () => {
    pages();
    expect(absoluteLink("/stock/sku/view?id=k1&place=loc-store-bandra&state=ready")).toBe(`${O}${PAGES}/stock/sku/view/?id=k1&place=loc-store-bandra&state=ready`);
  });

  it("a hash is kept and the slash goes before it", () => {
    pages();
    expect(absoluteLink("/selling/till#pay")).toBe(`${O}${PAGES}/selling/till/#pay`);
    expect(absoluteLink("/selling/sales/view?id=s1#lines")).toBe(`${O}${PAGES}/selling/sales/view/?id=s1#lines`);
  });

  it("a path without a query gets the trailing slash too", () => {
    pages();
    expect(absoluteLink("/selling/till")).toBe(`${O}${PAGES}/selling/till/`);
  });

  it("with no window (server) the link is basePath + path, without an origin", () => {
    pages();
    vi.stubGlobal("window", undefined);
    expect(absoluteLink("/selling/sales/view?id=sale-1")).toBe(`${PAGES}/selling/sales/view?id=sale-1`);
  });

  it("never contains 'undefined', 'null' or '//' after the origin", () => {
    for (const set of [pages, local]) {
      set();
      const link = absoluteLink(recordHref("sales", "sale-1"));
      expect(link).not.toMatch(/undefined|null/);
      expect(link.slice(O.length)).not.toContain("//");
    }
  });
});

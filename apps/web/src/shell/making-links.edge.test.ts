// S5.1 edges: Making record links (plan S5.1 AC 3).
import { editHref, recordHref, type RecordKind } from "./links";
import { areaForPath } from "./nav";

const MAKING: RecordKind[] = ["tech-packs", "production-orders", "inspections"];
const OTHERS: [RecordKind, string][] = [
  ["styles", "/stock"],
  ["transfers", "/stock"],
  ["orders", "/selling"],
  ["promotions", "/selling"],
  ["arrivals", "/warehouse"],
  ["manifests", "/warehouse"],
  ["purchase-orders", "/buying"],
  ["samples", "/buying"],
  ["templates", "/buying"],
];

const awkward = [
  ["a space", "TP 0001"],
  ["a slash", "PO/2627/0001"],
  ["a question mark", "what?x"],
  ["an ampersand and equals", "a&b=c"],
  ["a hash", "ins#7"],
  ["a percent sign", "100%"],
  ["an already-encoded looking id", "a%20b"],
  ["a plus sign", "a+b"],
  ["unicode", "टेक-पैक-००१ ✓"],
  ["a backslash (Windows-style)", "C:\\making\\tp\\001"],
  ["leading and trailing spaces", "  TP-1  "],
  ["dots that look like a parent path", "../../buying"],
];

const idOf = (href: string) => new URL(href, "http://x").searchParams.get("id");
const pathOf = (href: string) => new URL(href, "http://x").pathname;
const onlyOneId = (href: string) => {
  expect(href.indexOf("#")).toBe(-1);
  expect(href.split("?")).toHaveLength(2);
  expect(href.slice(href.indexOf("?") + 1).split("&")).toHaveLength(1);
};

describe("Making record kinds live under /making (AC 3)", () => {
  it.each(MAKING)("%s view and edit go to /making/<kind>/view|edit", (kind) => {
    expect(recordHref(kind, "x1")).toBe(`/making/${kind}/view?id=x1`);
    expect(editHref(kind, "x1")).toBe(`/making/${kind}/edit?id=x1`);
  });

  it.each(MAKING)("%s links land in the Making area", (kind) => {
    expect(areaForPath(recordHref(kind, "a/b#c"))).toEqual({ area: "making", label: "Making" });
    expect(areaForPath(editHref(kind, "a?b"))?.area).toBe("making");
  });

  it.each(MAKING.flatMap((k) => awkward.map(([what, id]) => [k, what, id] as const)))("%s round-trips an id with %s", (kind, _what, id) => {
    for (const href of [recordHref(kind, id), editHref(kind, id)]) {
      expect(idOf(href)).toBe(id);
      expect(pathOf(href)).toBe(`/making/${kind}/${href.includes("/edit?") ? "edit" : "view"}`);
      onlyOneId(href);
    }
  });

  it.each(MAKING)("%s keeps an empty id as an empty id=", (kind) => {
    expect(recordHref(kind, "")).toBe(`/making/${kind}/view?id=`);
    expect(idOf(editHref(kind, ""))).toBe("");
  });

  it("encodes exactly once (no double decode of a percent)", () => {
    expect(recordHref("inspections", "%41")).toBe("/making/inspections/view?id=%2541");
    expect(recordHref("production-orders", "PO/1 2")).toBe("/making/production-orders/view?id=PO%2F1%202");
  });
});

describe("existing kinds are unchanged (AC 3)", () => {
  it.each(OTHERS)("%s stays under %s", (kind, base) => {
    expect(recordHref(kind, "x")).toBe(`${base}/${kind}/view?id=x`);
    expect(editHref(kind, "x")).toBe(`${base}/${kind}/edit?id=x`);
  });

  it("no non-Making kind lands in /making", () => {
    for (const [kind] of OTHERS) expect(pathOf(recordHref(kind, "x")).startsWith("/making/"), kind).toBe(false);
  });
});

describe("an unknown kind (outside the type) keeps the old /buying fallback", () => {
  it.each(["tech-pack", "techpacks", "Tech-packs", "production-order", "inspection", "making", "factories", ""])("%j falls back to /buying, never /making", (kind) => {
    const href = recordHref(kind as RecordKind, "x");
    expect(href).toBe(`/buying/${kind}/view?id=x`);
    expect(pathOf(href).startsWith("/making")).toBe(false);
  });
});

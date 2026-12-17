// E1.8 edges: SKU-level values on the SKU page (AC 1-3, R10 stored per SKU, D9 values of fields that no longer apply are kept).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { skusOf, type Style } from "@enzi/domain/product/style";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import seedStyles from "@/src/data/seed/stock/styles.json";
import users from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";
import { departmentRepo, fieldRepo } from "../product-setup/data";
import { styleRepo } from "../styles/data";
import { SkuDetail } from "./sku-detail";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/stock/sku/view",
}));

const styles = (seedStyles as unknown as Style[]).filter((s) => s.status === "active");
const skusIn = (dep: string) => styles.filter((s) => s.departmentId === dep).flatMap(skusOf);
const firstSku = (code: string) => skusOf(styles.find((s) => s.code === code)!)[0];

const A = "sku-form-legging-navy-s";
const A_CODE = "ENZ-SS27-FORM-LEGGING-NAVY-S";
const B = "sku-form-legging-charcoal-m";
const WEIGHT = "Weight in grams";
const INSEAM = "Inseam in cm";
const INSEAM_KEY = "inseam-in-cm";

const open = (id: string) =>
  render(
    <AppProviders>
      <SkuDetail id={id} />
    </AppProviders>,
  );
const styleByCode = async (code: string) => (await styleRepo.list({ pageSize: 10_000 })).items.find((s) => s.code === code)!;
const legging = () => styleByCode("form-legging");
const card = async () => (await screen.findByRole("heading", { name: "Details" })).closest<HTMLElement>('[data-slot="card"]')!;
/** The value shown beside a label in the Details card. */
const shown = (c: HTMLElement, label: string) => within(c).getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
const labels = (c: HTMLElement) => Array.from(c.querySelectorAll("dt")).map((d) => d.textContent);
const editDialog = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Edit details" }));
  return screen.findByRole("dialog");
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save details" }));
const activityLines = async () => (await activityRepo.list({ pageSize: 10_000 })).items.filter((a) => /Edited details of/.test(a.text));

const founderField = (over: Record<string, unknown>) =>
  fieldRepo.create({
    key: "fit-note",
    label: "Fit note",
    type: "text",
    level: { kind: "division", id: "div-apparel" },
    appliesTo: "sku",
    required: false,
    group: "Fit and construction",
    status: "active",
    ...over,
  } as Parameters<typeof fieldRepo.create>[0]);

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
});

beforeEach(() => {
  resetAll();
  localStorage.setItem(SESSION_KEY, "usr-sujith");
});

afterEach(() => vi.restoreAllMocks());

describe("AC1: which fields the Details card lists", () => {
  it.each(skusIn("dep-women-bottoms").map((s) => s.id))("Women bottoms SKU %s shows Inseam and Weight, both Not set", async (id) => {
    open(id);
    const c = await card();
    expect(labels(c)).toEqual([WEIGHT, INSEAM]);
    expect(shown(c, WEIGHT)).toBe("Not set");
    expect(shown(c, INSEAM)).toBe("Not set");
  });

  it("the seed has Women bottoms SKUs in more than one style (the loop above is not vacuous)", () => {
    expect(new Set(skusIn("dep-women-bottoms").map((s) => s.styleId)).size).toBeGreaterThanOrEqual(2);
  });

  it.each(["steady-short", "sprint-short", "flex-jogger", "trail-pant"])("Men/Unisex bottoms (%s) show Weight but not Inseam", async (code) => {
    open(firstSku(code).id);
    const c = await card();
    expect(labels(c)).toEqual([WEIGHT]);
  });

  const perDepartment = [...new Set(styles.map((s) => s.departmentId!))].map((dep) => [dep, skusIn(dep)[0].id]);
  it.each(perDepartment)("department %s shows Weight in grams", async (_dep, id) => {
    open(id);
    expect(labels(await card())).toContain(WEIGHT);
  });

  it("covers all 11 seeded departments", () => {
    expect(perDepartment).toHaveLength(11);
  });

  it("a style with no department shows no Details card and no Edit details, but the stock part still renders", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { departmentId: undefined });
    open(A);
    expect(await screen.findByRole("heading", { name: /^Why \d+ and not \d+$/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Details" })).toBeNull();
    expect(screen.queryByText(WEIGHT)).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
  });

  it("a style whose department no longer exists shows no card (no crash)", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { departmentId: "dep-gone" });
    open(A);
    expect(await screen.findByRole("heading", { name: /^Why \d+ and not \d+$/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Details" })).toBeNull();
  });

  it("a style-level founder field (Sustainability, Apparel) is not on the SKU card", async () => {
    open(A);
    const c = await card();
    expect(within(c).queryByText("Sustainability")).toBeNull();
  });
});

describe("while the product tree is loading", () => {
  it.each([
    ["fields", () => fieldRepo],
    ["departments", () => departmentRepo],
  ] as const)("with %s pending: no card, then the full card once, never a partial one", async (_what, repo) => {
    const r = repo() as { list: (q: unknown) => Promise<unknown> };
    const real = r.list.bind(r);
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    vi.spyOn(r, "list").mockImplementation(async (q) => {
      await gate;
      return real(q);
    });
    const seen: string[][] = [];
    const watch = new MutationObserver(() => {
      const h = Array.from(document.querySelectorAll("h2")).find((x) => x.textContent === "Details");
      if (h) seen.push(Array.from(document.querySelectorAll("dt")).map((d) => d.textContent ?? ""));
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    open(A);
    expect(await screen.findByRole("heading", { name: /^Why \d+ and not \d+$/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Details" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
    expect(seen).toEqual([]);
    release();
    const c = await card();
    expect(labels(c)).toEqual([WEIGHT, INSEAM]);
    watch.disconnect();
    expect(seen.length).toBeGreaterThan(0);
    for (const snap of seen) expect(snap).toEqual(expect.arrayContaining([WEIGHT, INSEAM]));
  });
});

describe("founder SKU fields", () => {
  it.each([
    ["Men tops", "pulse-tank", true],
    ["Women bottoms", "form-legging", true],
    ["Unisex layers", "shell-jacket", true],
    ["Unisex accessories (other division)", "arch-cap", false],
  ] as const)("a field set at the Apparel division: %s shows it = %s", async (_dep, code, has) => {
    await founderField({});
    open(firstSku(code).id);
    const c = await card();
    if (has) expect(labels(c)).toContain("Fit note");
    else expect(labels(c)).not.toContain("Fit note");
  });

  it("a retired SKU field is not shown, and its stored value survives a save (D9)", async () => {
    await founderField({ key: "old-tag", label: "Old tag", status: "retired" });
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [A]: { "old-tag": "keep", weightGrams: 100 } } });
    open(A);
    const c = await card();
    expect(within(c).queryByText("Old tag")).toBeNull();
    expect(within(c).queryByText("keep")).toBeNull();
    const d = await editDialog();
    expect(within(d).queryByLabelText("Old tag")).toBeNull();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "120" } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ "old-tag": "keep", weightGrams: 120 }));
  });

  it("a required text field blocks save; the message sits under that field", async () => {
    await founderField({ required: true });
    open(A);
    const d = await editDialog();
    save();
    const input = within(d).getByLabelText("Fit note");
    await waitFor(() => expect(input).toHaveAccessibleDescription("Enter Fit note."));
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect((await legging()).skuAttributes?.[A]).toBeUndefined();
    expect(await activityLines()).toHaveLength(0);
  });

  it("a required pick field: refused on its placeholder, saved once picked", async () => {
    await founderField({ key: "sheen", label: "Finish", type: "pick", options: ["Matte", "Gloss"], required: true, level: { kind: "all" } });
    open(A);
    const d = await editDialog();
    save();
    const trigger = within(d).getByRole("combobox", { name: "Finish" });
    await waitFor(() => expect(trigger).toHaveAccessibleDescription("Pick Finish."));
    expect((await legging()).skuAttributes?.[A]).toBeUndefined();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Gloss" }));
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ sheen: "Gloss" }));
    expect(shown(await card(), "Finish")).toBe("Gloss");
  });
});

describe("number values", () => {
  it.each([
    ["0", 0, "0"],
    ["-5", -5, "-5"],
    ["12.5", 12.5, "12.5"],
    ["  42  ", 42, "42"],
    [".5", 0.5, "0.5"],
  ])("%j is saved as the number %s and shown as %s", async (typed, stored, text) => {
    open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: typed } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]?.weightGrams).toBe(stored));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(shown(await card(), WEIGHT)).toBe(text);
  });

  it.each(["1,000", "12 kg", "heavy", "Infinity", "--1"])("%j is refused with 'Enter a number.' under Weight", async (typed) => {
    open(A);
    const d = await editDialog();
    const input = within(d).getByLabelText(WEIGHT);
    fireEvent.change(input, { target: { value: typed } });
    save();
    await waitFor(() => expect(input).toHaveAccessibleDescription("Enter a number."));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect((await legging()).skuAttributes?.[A]).toBeUndefined();
    expect(await activityLines()).toHaveLength(0);
  });

  it("an error on one field does not block on the other after it is fixed", async () => {
    open(A);
    const d = await editDialog();
    const w = within(d).getByLabelText(WEIGHT);
    fireEvent.change(w, { target: { value: "1,000" } });
    save();
    await waitFor(() => expect(w).toHaveAccessibleDescription("Enter a number."));
    fireEvent.change(w, { target: { value: "1000" } });
    fireEvent.change(within(d).getByLabelText(INSEAM), { target: { value: "71" } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ weightGrams: 1000, [INSEAM_KEY]: 71 }));
  });
});

describe("clearing and keeping values", () => {
  it("clearing one value removes its key; the other stays", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [A]: { weightGrams: 100, [INSEAM_KEY]: 70 } } });
    open(A);
    const d = await editDialog();
    expect(within(d).getByLabelText(INSEAM)).toHaveValue("70");
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "" } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ [INSEAM_KEY]: 70 }));
    expect((await legging()).skuAttributes?.[A]).not.toHaveProperty("weightGrams");
    await waitFor(() => expect(shown(screen.getByRole("heading", { name: "Details" }).closest<HTMLElement>('[data-slot="card"]')!, WEIGHT)).toBe("Not set"));
  });

  it("clearing every value leaves no keys for the SKU", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [A]: { weightGrams: 100, [INSEAM_KEY]: 70 } } });
    open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "   " } });
    fireEvent.change(within(d).getByLabelText(INSEAM), { target: { value: "" } });
    save();
    await waitFor(async () => expect(Object.keys((await legging()).skuAttributes?.[A] ?? {})).toEqual([]));
  });

  it("saving SKU A leaves SKU B, the style's own fields and other styles untouched", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [B]: { weightGrams: 9, [INSEAM_KEY]: 66 } } });
    const before = await legging();
    const bike = await styleByCode("core-bike-short");
    open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "200" } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ weightGrams: 200 }));
    const after = await legging();
    expect(after.skuAttributes?.[B]).toEqual({ weightGrams: 9, [INSEAM_KEY]: 66 });
    expect(Object.keys(after.skuAttributes ?? {}).sort()).toEqual([A, B].sort());
    const { skuAttributes: _a, updatedAt: _u1, ...restAfter } = after;
    const { skuAttributes: _b, updatedAt: _u2, ...restBefore } = before;
    expect(restAfter).toEqual(restBefore);
    expect(await styleByCode("core-bike-short")).toEqual(bike);
  });

  it("SKU B's page still shows its own values after A was saved", async () => {
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [B]: { weightGrams: 9 } } });
    const first = open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "200" } });
    save();
    await waitFor(async () => expect((await legging()).skuAttributes?.[A]).toEqual({ weightGrams: 200 }));
    first.unmount();
    open(B);
    const c = await card();
    expect(shown(c, WEIGHT)).toBe("9");
    expect(shown(c, INSEAM)).toBe("Not set");
  });
});

describe("activity, cancel and reopen", () => {
  it("one save writes exactly one activity line on the style, naming the SKU code", async () => {
    const s = await legging();
    open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "150" } });
    save();
    await waitFor(async () => expect(await activityLines()).toHaveLength(1));
    const [line] = await activityLines();
    expect(line).toMatchObject({ recordType: "style", recordId: s.id, text: `Edited details of ${A_CODE}` });
  });

  it("Cancel saves nothing, logs nothing, and the next open shows the stored value, not the draft", async () => {
    open(A);
    let d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "999" } });
    fireEvent.click(within(d).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await legging()).skuAttributes?.[A]).toBeUndefined();
    expect(await activityLines()).toHaveLength(0);
    expect(shown(await card(), WEIGHT)).toBe("Not set");
    d = await editDialog();
    expect(within(d).getByLabelText(WEIGHT)).toHaveValue("");
  });

  it("Escape saves nothing", async () => {
    open(A);
    const d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "999" } });
    fireEvent.keyDown(d, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await legging()).skuAttributes?.[A]).toBeUndefined();
    expect(await activityLines()).toHaveLength(0);
  });

  it("reopening after a save shows the saved values", async () => {
    open(A);
    let d = await editDialog();
    fireEvent.change(within(d).getByLabelText(WEIGHT), { target: { value: "210" } });
    fireEvent.change(within(d).getByLabelText(INSEAM), { target: { value: "71.5" } });
    save();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(async () => expect(shown(await card(), INSEAM)).toBe("71.5"));
    d = await editDialog();
    expect(within(d).getByLabelText(WEIGHT)).toHaveValue("210");
    expect(within(d).getByLabelText(INSEAM)).toHaveValue("71.5");
  });
});

describe("who may edit", () => {
  const readOnly = users.filter((u) => u.role !== "founder" && u.role !== "sourcing");
  it.each(readOnly.map((u) => [u.role, u.id]))("%s sees the values but no Edit details button", async (_role, id) => {
    const s = await legging();
    await styleRepo.update(s.id, { skuAttributes: { [A]: { weightGrams: 180 } } });
    localStorage.setItem(SESSION_KEY, id);
    open(A);
    const c = await card();
    expect(shown(c, WEIGHT)).toBe("180");
    expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
  });

  it("sourcing (style.manage) gets Edit details", async () => {
    localStorage.setItem(SESSION_KEY, "usr-aditi");
    open(A);
    await card();
    expect(await screen.findByRole("button", { name: "Edit details" })).toBeInTheDocument();
  });
});

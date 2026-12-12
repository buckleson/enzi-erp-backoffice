// S-G.7 edges: the promotions list (roles, chips, the 00:30 IST start) and the promotion form (each kind's validation,
// switching kind, percent and quantity bounds, styles picker, birthday, double save, editing).
import { ROLES, canSee } from "@enzi/domain/access";
import type { UserRole } from "@enzi/domain";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import users from "@/src/data/seed/users.json";
import styles from "@/src/data/seed/stock/styles.json";
import { SESSION_KEY } from "@/src/data/session";

import { promotionRepo, type PromotionRow } from "./data";
import { PromotionForm } from "./promotion-form";
import { PromotionsList } from "./promotions-list";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/selling/promotions", useSearchParams: () => new URLSearchParams() }));

const FOUNDER = "usr-sujith";
const idFor = (role: UserRole) => users.find((u) => u.role === role)!.id;
const as = (userId: string, ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};
const all = async () => (await promotionRepo.list({ pageSize: 1000 })).items;
const seedIds = new Set(["promo-enzi10", "promo-tees-b2g1", "promo-hoodie-drop", "promo-birthday"]);
const added = async () => (await all()).filter((r) => !seedIds.has(r.id));

const choose = async (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save promotion" }));
const openNew = async () => {
  as(FOUNDER, <PromotionForm />);
  await screen.findByLabelText("Name");
};
const fillBase = (name = "Edge", pct = "10", endsOn = "2027-01-31") => {
  type("Name", name);
  type("Percent off", pct);
  type("Ends on", endsOn);
};
const savedOk = async () => {
  await waitFor(() => expect(push).toHaveBeenCalledWith("/selling/promotions"));
  return (await added())[0]!;
};

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
  localStorage.clear();
  push.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 13, 10, 0));
});
afterEach(() => vi.useRealTimers());

describe("PromotionsList", () => {
  it("at 00:30 IST on 2026-12-17 the hoodie drop is already live", async () => {
    vi.setSystemTime(new Date(2026, 11, 17, 0, 30));
    as(FOUNDER, <PromotionsList />);
    await screen.findByText("Shift hoodie price drop");
    fireEvent.click(screen.getByRole("radio", { name: "Live" }));
    expect(screen.getByText("Shift hoodie price drop")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Scheduled" }));
    expect(screen.queryByText("Shift hoodie price drop")).not.toBeInTheDocument();
  });

  it("at 23:59 the day before it is still scheduled", async () => {
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59));
    as(FOUNDER, <PromotionsList />);
    await screen.findByText("Shift hoodie price drop");
    fireEvent.click(screen.getByRole("radio", { name: "Scheduled" }));
    expect(screen.getByText("Shift hoodie price drop")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 promotions")).toBeInTheDocument();
  });

  it("the Ended chip shows an empty table on the demo date, then the ENZI10 code the day after it ends", async () => {
    as(FOUNDER, <PromotionsList />);
    await screen.findByText("ENZI10 welcome code");
    fireEvent.click(screen.getByRole("radio", { name: "Ended" }));
    expect(screen.getByText("No promotion matches this filter.")).toBeInTheDocument();
  });

  it("the day after ENZI10 ends it is listed as Ended", async () => {
    vi.setSystemTime(new Date(2027, 3, 1, 9, 0));
    as(FOUNDER, <PromotionsList />);
    await screen.findByText("ENZI10 welcome code");
    fireEvent.click(screen.getByRole("radio", { name: "Ended" }));
    expect(screen.getByText("ENZI10 welcome code")).toBeInTheDocument();
    expect(screen.queryByText("Member birthday offer")).not.toBeInTheDocument();
  });

  it("shows the kind, the dates, a status pill and the style name in what it gives", async () => {
    as(FOUNDER, <PromotionsList />);
    const row = (await screen.findByText("Shift hoodie price drop")).closest("tr")!;
    expect(within(row).getByText("Price drop")).toBeInTheDocument();
    expect(within(row).getByText("20% off on Shift Hoodie")).toBeInTheDocument();
    expect(within(row).getByText("2026-12-17")).toBeInTheDocument();
    expect(within(row).getByText("2027-01-17")).toBeInTheDocument();
    expect(within(row).getByText("Scheduled")).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it("founder names link to the edit route with ?id=", async () => {
    as(FOUNDER, <PromotionsList />);
    expect(await screen.findByRole("link", { name: "ENZI10 welcome code" })).toHaveAttribute("href", "/selling/promotions/edit?id=promo-enzi10");
    expect(screen.getByRole("link", { name: "Add a promotion" })).toHaveAttribute("href", "/selling/promotions/new");
  });

  const others = ROLES.map((r) => r.id).filter((r) => r !== "founder");
  it.each(others)("%s sees the list (if they see Selling) with no add or edit link", async (role) => {
    as(idFor(role), <PromotionsList />);
    expect(await screen.findByText("ENZI10 welcome code")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a promotion" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "ENZI10 welcome code" })).not.toBeInTheDocument();
  });

  it("every role that sees Selling is covered by the seed users", () => {
    for (const r of ROLES.map((x) => x.id).filter((x) => canSee({ role: x }, "selling"))) expect(users.some((u) => u.role === r), r).toBe(true);
  });
});

describe("PromotionForm: roles and routes", () => {
  it.each(ROLES.map((r) => r.id).filter((r) => r !== "founder"))("%s opening a promotion by URL gets the read-only notice", async (role) => {
    as(idFor(role), <PromotionForm id="promo-enzi10" />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save promotion" })).not.toBeInTheDocument();
  });

  it("an unknown id says it could not be found, with a link back", async () => {
    as(FOUNDER, <PromotionForm id="promo-nope" />);
    expect(await screen.findByText("We could not find this promotion.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to promotions" })).toHaveAttribute("href", "/selling/promotions");
  });
});

describe("PromotionForm: validation per kind", () => {
  it("an empty code offer flags name and percent and saves nothing (cross-field checks wait for a numeric percent)", async () => {
    await openNew();
    save();
    expect(await screen.findByText("Enter a percent from 1 to 100.")).toBeInTheDocument();
    expect(screen.getByText("Enter a name.")).toBeInTheDocument();
    expect(screen.queryByText(/Too small/)).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(await added()).toHaveLength(0);
  });

  it.each(["0", "101", "-5", "abc", "1e3"])("percent %s is rejected", async (pct) => {
    await openNew();
    fillBase("Edge", pct);
    type("Code", "EDGE");
    save();
    expect(await screen.findByText("Enter a percent from 1 to 100.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["1", 1],
    ["100", 100],
    ["12.5", 12.5],
    [" 15 ", 15],
  ])("percent %s is accepted and saved as %s (decimals allowed)", async (pct, want) => {
    await openNew();
    fillBase("Edge", pct);
    type("Code", "EDGE");
    save();
    expect((await savedOk()).pct).toBe(want);
  });

  it("a whitespace-only code is treated as no code", async () => {
    await openNew();
    fillBase();
    type("Code", "   ");
    save();
    expect(await screen.findByText("A code offer needs a code")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("a code is trimmed before saving", async () => {
    await openNew();
    fillBase();
    type("Code", "  WINTER5  ");
    save();
    expect((await savedOk()).code).toBe("WINTER5");
  });

  const settle = () => act(() => new Promise((r) => setTimeout(r, 50)));

  it.each(["ENZI10", " enzi10 ", "Enzi10"])("code %j clashing with the seeded ENZI10 on overlapping dates is refused", async (code) => {
    await openNew();
    await settle();
    fillBase();
    type("Code", code);
    save();
    expect(await screen.findByText("Code ENZI10 is already used by ENZI10 welcome code on those dates.".replace("ENZI10 is", `${code.trim()} is`))).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(await added()).toHaveLength(0);
  });

  it("a code overlapping on only the last day (start = the other's end) is refused", async () => {
    await openNew();
    await settle();
    type("Name", "Edge");
    type("Percent off", "10");
    type("Starts on", "2027-03-31");
    type("Ends on", "2027-04-30");
    type("Code", "ENZI10");
    save();
    expect(await screen.findByText(/is already used by ENZI10 welcome code/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("the same code is allowed when the dates do not overlap (the day after ENZI10 ends)", async () => {
    await openNew();
    await settle();
    type("Name", "Edge");
    type("Percent off", "10");
    type("Starts on", "2027-04-01");
    type("Ends on", "2027-04-30");
    type("Code", "ENZI10");
    save();
    expect((await savedOk()).code).toBe("ENZI10");
    expect((await all()).filter((r) => r.code === "ENZI10")).toHaveLength(2);
  });

  it("editing ENZI10 itself does not clash with its own code", async () => {
    as(FOUNDER, <PromotionForm id="promo-enzi10" />);
    await screen.findByDisplayValue("ENZI10 welcome code");
    await settle();
    type("Percent off", "11");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/selling/promotions"));
    expect(screen.queryByText(/is already used/)).not.toBeInTheDocument();
    expect((await all()).find((r) => r.id === "promo-enzi10")!.pct).toBe(11);
  });

  it("an end date before the start date is rejected", async () => {
    await openNew();
    fillBase("Edge", "10", "2026-12-12");
    type("Code", "EDGE");
    save();
    expect(await screen.findByText("End date must not be before the start date")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("an end date equal to the start date is a valid one-day promotion", async () => {
    await openNew();
    fillBase("Edge", "10", "2026-12-13");
    type("Code", "EDGE");
    save();
    expect(await savedOk()).toMatchObject({ startsOn: "2026-12-13", endsOn: "2026-12-13" });
  });

  it("buy X get Y needs both quantities", async () => {
    await openNew();
    await choose("Kind", "Buy X get Y");
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    fillBase("Edge", "100");
    save();
    expect(await screen.findAllByText("Enter a whole number, 1 or more.")).toHaveLength(2);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["0", "1"],
    ["2", "0"],
    ["1.5", "1"],
    ["2", "-1"],
  ])("buy %s get %s is rejected", async (buy, get) => {
    await openNew();
    await choose("Kind", "Buy X get Y");
    fillBase("Edge", "100");
    type("Buy quantity", buy);
    type("Get quantity", get);
    save();
    expect(await screen.findByText("Enter a whole number, 1 or more.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("buy 1 get 1 saves with its quantities", async () => {
    await openNew();
    await choose("Kind", "Buy X get Y");
    fillBase("Edge", "100");
    type("Buy quantity", "1");
    type("Get quantity", "1");
    save();
    expect(await savedOk()).toMatchObject({ kind: "buy-x-get-y", buyQty: 1, getQty: 1 });
  });

  it("a price drop needs no code or quantities", async () => {
    await openNew();
    await choose("Kind", "Price drop");
    fillBase("Edge", "20");
    save();
    expect(await savedOk()).toMatchObject({ kind: "price-drop", pct: 20 });
  });
});

describe("PromotionForm: switching kind", () => {
  it("a code typed then switched to a price drop is hidden and not saved", async () => {
    await openNew();
    fillBase();
    type("Code", "LEFTOVER");
    await choose("Kind", "Price drop");
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    save();
    const row = await savedOk();
    expect(row.kind).toBe("price-drop");
    expect(row.code).toBeUndefined();
  });

  it("quantities typed then switched to a member offer are not saved", async () => {
    await openNew();
    await choose("Kind", "Buy X get Y");
    fillBase();
    type("Buy quantity", "2");
    type("Get quantity", "1");
    await choose("Kind", "Member offer");
    expect(screen.queryByLabelText("Buy quantity")).not.toBeInTheDocument();
    save();
    const row = await savedOk();
    expect(row.buyQty).toBeUndefined();
    expect(row.getQty).toBeUndefined();
  });

  it.each(["Discount code", "Buy X get Y", "Price drop"])("the birthday checkbox is hidden for %s", async (label) => {
    await openNew();
    await choose("Kind", label);
    expect(screen.queryByLabelText("Only in the member's birthday month")).not.toBeInTheDocument();
  });

  it("a member offer shows the birthday checkbox and saves it when ticked", async () => {
    await openNew();
    await choose("Kind", "Member offer");
    fillBase();
    fireEvent.click(screen.getByLabelText("Only in the member's birthday month"));
    save();
    expect((await savedOk()).birthday).toBe(true);
  });

  it("birthday ticked on a member offer then switched to a code offer is not saved", async () => {
    await openNew();
    await choose("Kind", "Member offer");
    fillBase();
    fireEvent.click(screen.getByLabelText("Only in the member's birthday month"));
    await choose("Kind", "Discount code");
    type("Code", "EDGE");
    save();
    const row = await savedOk();
    expect(row.birthday).toBeUndefined();
  });
});

describe("PromotionForm: styles picker", () => {
  const picker = () => within(screen.getByRole("group", { name: "Styles" }));

  it("none ticked saves an empty list (all styles)", async () => {
    await openNew();
    await picker().findByLabelText("Pace Tee");
    fillBase();
    type("Code", "EDGE");
    save();
    expect((await savedOk()).styleCodes).toEqual([]);
  });

  it("all ticked saves every style code; untick one drops it", async () => {
    await openNew();
    await picker().findByLabelText("Pace Tee");
    for (const s of styles) fireEvent.click(picker().getByLabelText(s.name));
    fireEvent.click(picker().getByLabelText("Pace Tee"));
    fillBase();
    type("Code", "EDGE");
    save();
    const row = await savedOk();
    expect([...row.styleCodes].sort()).toEqual(styles.map((s) => s.code).filter((c) => c !== "pace-tee").sort());
  });

  it("every seeded style is offered once", async () => {
    await openNew();
    await picker().findByLabelText("Pace Tee");
    expect(picker().getAllByRole("checkbox")).toHaveLength(styles.length);
  });
});

describe("PromotionForm: saving", () => {
  it("a double click on save makes one promotion", async () => {
    await openNew();
    fillBase();
    type("Code", "ONCE");
    const btn = screen.getByRole("button", { name: "Save promotion" });
    await act(async () => {
      fireEvent.click(btn);
      fireEvent.click(btn);
    });
    await waitFor(() => expect(push).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect((await added()).filter((r) => r.code === "ONCE")).toHaveLength(1);
  });

  it("editing keeps the id and createdAt and changes the fields", async () => {
    const before = (await all()).find((r) => r.id === "promo-enzi10")!;
    as(FOUNDER, <PromotionForm id="promo-enzi10" />);
    expect(await screen.findByDisplayValue("ENZI10 welcome code")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Edit this promotion" })).toBeInTheDocument();
    type("Percent off", "12");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/selling/promotions"));
    const after = (await all()).find((r) => r.id === "promo-enzi10")!;
    expect(after.pct).toBe(12);
    expect(after.createdAt).toBe(before.createdAt);
    expect((await all()).length).toBe(4);
  });

  it("editing a code offer into a price drop drops the old code", async () => {
    as(FOUNDER, <PromotionForm id="promo-enzi10" />);
    await screen.findByDisplayValue("ENZI10 welcome code");
    await choose("Kind", "Price drop");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const after = (await all()).find((r) => r.id === "promo-enzi10")! as PromotionRow;
    expect(after.kind).toBe("price-drop");
    expect(after.code).toBeUndefined();
  });

  it("unticking birthday on the seeded member offer saves it as not birthday-only", async () => {
    as(FOUNDER, <PromotionForm id="promo-birthday" />);
    await screen.findByDisplayValue("Member birthday offer");
    const box = screen.getByLabelText("Only in the member's birthday month");
    expect(box).toBeChecked();
    fireEvent.click(box);
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await all()).find((r) => r.id === "promo-birthday")!.birthday).not.toBe(true);
  });

  it("editing the birthday member offer into a code offer saves (birthday is dropped)", async () => {
    as(FOUNDER, <PromotionForm id="promo-birthday" />);
    await screen.findByDisplayValue("Member birthday offer");
    await choose("Kind", "Discount code");
    type("Code", "BDAY");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const after = (await all()).find((r) => r.id === "promo-birthday")!;
    expect(after).toMatchObject({ kind: "code", code: "BDAY" });
    expect(after.birthday).not.toBe(true);
  });
});

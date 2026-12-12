// S-G.12 edges: "Sold out here. Similar:" at the till. Synthetic men's accessories (no seeded style shares that category and
// gender), so the only neighbours are the ones each test builds: store scope, reserved stock, early access, member/offer
// prices, the suggestion lifecycle and roles.
import type { Style } from "@enzi/domain/product/style";
import { STORE_OWNER_ID } from "@enzi/domain/sales/pos-sale";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { styleRepo } from "@/src/modules/stock/styles/data";
import { promotionRepo } from "../promotions/data";
import { sessionRepo } from "./data";
import { TillPage } from "./till-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

const FOUNDER = "usr-sujith";
const PRIYA = "usr-priya"; // store, Bandra
const NEHA = "usr-neha"; // support
const ANIL = "usr-anil"; // auditor
const BANDRA = "loc-store-bandra";
const KHAN = "loc-store-khan";
const BHIWANDI = "loc-bhiwandi";
const MEMBER_PHONE = "9800010001"; // cus-001, member, no birthday
const GUEST_PHONE = "9800010029"; // cus-029, not a member
const NOBODY_PHONE = "9800099999";
const HEADING = "Sold out here. Similar:";
const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 11, 12) }); // today 2026-12-11 (IST)
});
afterEach(() => vi.useRealTimers());

type Opt = Partial<Pick<Style, "memberPrice" | "launchOn" | "colours" | "sizes" | "category" | "gender">>;
/** A men's accessory style with one colour (slate) in size M unless told otherwise. */
async function style(code: string, name: string, mrp: number, o: Opt = {}) {
  return styleRepo.createWithId(`sty-${code}`, {
    code,
    name,
    category: "accessories",
    gender: "men",
    season: "AW27",
    colours: [{ code: "slate", name: "Slate", swatch: "slate" }],
    sizes: ["M"],
    mrp,
    cost: 100,
    hsn: "6505",
    status: "active",
    ...o,
  } as never);
}
const sku = (code: string, colour = "slate", size = "m") => ({ id: `sku-${code}-${colour}-${size}`, code: `ENZ-AW27-${code}-${colour}-${size}`.toUpperCase() });
async function put(skuId: string, locationId: string, qty: number, state: "ready" | "reserved" = "ready") {
  await ledgerRepo.append([{ at: new Date().toISOString(), skuId, locationId, state, ownerId: STORE_OWNER_ID, qty, kind: "opening", by: "test", refId: "t-sim" } as never]);
}
async function openTill(storeId = BANDRA) {
  await sessionRepo.create({ storeId, openedAt: "2026-12-11T03:30:00.000Z", openedBy: "x", float: 2000, status: "open" } as never);
}
/** The sold-out style: nothing ready at Bandra. */
const OUT = sku("zz-cap");
async function soldOutStyle() {
  await style("zz-cap", "Zed Cap", 1000);
}

const scan = (code: string) => {
  fireEvent.change(screen.getByLabelText("SKU code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
};
const attach = (phone: string) => {
  fireEvent.change(screen.getByLabelText("Customer mobile number"), { target: { value: phone } });
  fireEvent.click(screen.getByRole("button", { name: "Find customer" }));
};
const options = () => screen.queryAllByRole("button", { name: /^.+ · .+ · .+, ₹/ });
const option = (name: string, size = "M", colour = "Slate") => screen.findByRole("button", { name: new RegExp(`^${name} · ${colour} · ${size}, ₹`) });
const clean = () => expect(document.body.textContent).not.toMatch(/undefined|NaN/);
async function ring(user = PRIYA) {
  renderAs(<TillPage />, user);
  await screen.findByLabelText("SKU code");
}

describe("S-G.12 empty case", () => {
  it("no neighbour ready here (same size elsewhere, other sizes and other categories here) renders nothing, not even the heading", async () => {
    await soldOutStyle();
    await style("zz-beanie", "Zed Beanie", 1000, { sizes: ["M", "L"] });
    await put(sku("zz-beanie", "slate", "l").id, BANDRA, 5); // other size, in stock here
    await put(sku("zz-beanie").id, KHAN, 5); // same size, other store
    await style("zz-tee", "Zed Tee", 1000, { category: "tops" });
    await put(sku("zz-tee").id, BANDRA, 5); // same size, other category
    await style("zz-scarf", "Zed Scarf", 1000, { gender: "women" });
    await put(sku("zz-scarf").id, BANDRA, 5); // same size, other gender
    await openTill();
    await ring();
    scan(OUT.code);
    expect(await screen.findByText("Only 0 ready at this store")).toBeInTheDocument();
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
    expect(screen.queryByText(/Similar/)).not.toBeInTheDocument();
    expect(options()).toHaveLength(0);
    clean();
  });

  it("a sold-out SKU whose style has no other style at all in its category and gender renders nothing", async () => {
    await soldOutStyle();
    await openTill();
    await ring();
    scan(OUT.code);
    await screen.findByText("Only 0 ready at this store");
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });
});

describe("S-G.12 store scope", () => {
  it("stock only at another store, only at Bhiwandi, or only reserved here is not offered; ready here is", async () => {
    await soldOutStyle();
    await style("zz-khan", "Zed Khan", 1000);
    await put(sku("zz-khan").id, KHAN, 5);
    await style("zz-wh", "Zed Warehouse", 1000);
    await put(sku("zz-wh").id, BHIWANDI, 5);
    await style("zz-held", "Zed Held", 1000);
    await put(sku("zz-held").id, BANDRA, 5, "reserved");
    await style("zz-here", "Zed Here", 1500);
    await put(sku("zz-here").id, BANDRA, 1); // boundary: exactly one ready here
    await openTill();
    await ring();
    scan(OUT.code);
    expect(await screen.findByText(HEADING)).toBeInTheDocument();
    expect(await option("Zed Here")).toBeInTheDocument();
    expect(options()).toHaveLength(1);
    for (const n of ["Zed Khan", "Zed Warehouse", "Zed Held"]) expect(screen.queryByRole("button", { name: new RegExp(`^${n} ·`) })).not.toBeInTheDocument();
    clean();
  });

  it("caps at 3 options, nearest MRP first, and a same-style other colour counts", async () => {
    await style("zz-cap", "Zed Cap", 1000, { colours: [{ code: "slate", name: "Slate", swatch: "slate" }, { code: "sand", name: "Sand", swatch: "sand" }] });
    await put(sku("zz-cap", "sand").id, BANDRA, 2); // same style, other colour: gap 0
    for (const [code, name, mrp] of [["zz-a", "Zed A", 1100], ["zz-b", "Zed B", 1300], ["zz-c", "Zed C", 3000]] as const) {
      await style(code, name, mrp);
      await put(sku(code).id, BANDRA, 2);
    }
    await openTill();
    await ring();
    scan(OUT.code);
    await screen.findByText(HEADING);
    const names = options().map((b) => b.textContent);
    expect(names).toHaveLength(3);
    expect(names[0]).toMatch(/^Zed Cap · Sand · M, ₹1,000\.00$/);
    expect(names[1]).toMatch(/^Zed A · Slate · M, ₹1,100\.00$/);
    expect(names[2]).toMatch(/^Zed B · Slate · M, ₹1,300\.00$/);
    clean();
  });
});

describe("S-G.12 early access", () => {
  async function drops() {
    await soldOutStyle();
    await style("zz-now", "Zed Now", 1000, { launchOn: "2026-12-11" }); // launch day: everyone
    await style("zz-soon", "Zed Soon", 1000, { launchOn: "2026-12-13" }); // members from 12-11 (2 days, boundary in)
    await style("zz-later", "Zed Later", 1000, { launchOn: "2026-12-14" }); // members from 12-12 (boundary out)
    for (const c of ["zz-now", "zz-soon", "zz-later"]) await put(sku(c).id, BANDRA, 3);
    await openTill();
    await ring();
  }

  it("no customer and a guest are not offered a pre-launch style; launch-day style is offered", async () => {
    await drops();
    scan(OUT.code);
    await option("Zed Now");
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed Now"]);
    attach(GUEST_PHONE);
    await screen.findByText(/· Guest ·/);
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed Now"]);
  });

  it("attaching a member adds the style within 2 days of launch (not 3); detaching removes it again", async () => {
    await drops();
    scan(OUT.code);
    await option("Zed Now");
    attach(MEMBER_PHONE);
    await screen.findByText(/· Member ·/);
    await option("Zed Soon");
    expect(options().map((b) => b.textContent?.split(" · ")[0]).sort()).toEqual(["Zed Now", "Zed Soon"]);
    expect(screen.queryByRole("button", { name: /^Zed Later ·/ })).not.toBeInTheDocument();
    attach(NOBODY_PHONE);
    await waitFor(() => expect(screen.queryByText(/· Member ·/)).not.toBeInTheDocument());
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed Now"]);
    clean();
  });

  it("only pre-launch neighbours: nothing for a non-member, the list appears on attaching a member and goes on detaching", async () => {
    await soldOutStyle();
    await style("zz-soon", "Zed Soon", 1000, { launchOn: "2026-12-13" });
    await put(sku("zz-soon").id, BANDRA, 3);
    await openTill();
    await ring();
    scan(OUT.code);
    await screen.findByText("Only 0 ready at this store");
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
    attach(MEMBER_PHONE);
    expect(await screen.findByText(HEADING)).toBeInTheDocument();
    fireEvent.click(await option("Zed Soon"));
    expect(await screen.findByText("Zed Soon · Slate · M × 1")).toBeInTheDocument();
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });
});

describe("S-G.12 prices", () => {
  it("guest sees the MRP, member sees the member price; a tap adds a new line and the total re-prices", async () => {
    await soldOutStyle();
    await style("zz-m", "Zed Member", 2000, { memberPrice: 1800 });
    await put(sku("zz-m").id, BANDRA, 3);
    await openTill();
    await ring();
    attach(GUEST_PHONE);
    await screen.findByText(/· Guest ·/);
    scan(OUT.code);
    expect((await option("Zed Member")).textContent).toBe(`Zed Member · Slate · M, ${fmt(2000)}`);
    attach(MEMBER_PHONE);
    await screen.findByText(/· Member ·/);
    await waitFor(() => expect(options()[0]?.textContent).toBe(`Zed Member · Slate · M, ${fmt(1800)}`));
    fireEvent.click(options()[0]!);
    expect(await screen.findByText("Zed Member · Slate · M × 1")).toBeInTheDocument();
    expect(screen.getByText(`Total ${fmt(1800)}`)).toBeInTheDocument();
    clean();
  });

  it("ENZI10 typed: the option shows the code price when lower than the member price; a bad code leaves the MRP", async () => {
    await soldOutStyle();
    await style("zz-m", "Zed Member", 2000, { memberPrice: 1900 });
    await put(sku("zz-m").id, BANDRA, 3);
    await openTill();
    await ring();
    fireEvent.change(screen.getByLabelText("Offer code"), { target: { value: "NOPE" } });
    scan(OUT.code);
    expect((await option("Zed Member")).textContent).toBe(`Zed Member · Slate · M, ${fmt(2000)}`);
    fireEvent.change(screen.getByLabelText("Offer code"), { target: { value: " enzi10 " } });
    await waitFor(() => expect(options()[0]?.textContent).toBe(`Zed Member · Slate · M, ${fmt(1800)}`));
    attach(MEMBER_PHONE);
    await screen.findByText(/· Member ·/);
    expect(options()[0]?.textContent).toBe(`Zed Member · Slate · M, ${fmt(1800)}`); // 1800 (code) beats 1900 (member)
    fireEvent.click(options()[0]!);
    expect(await screen.findByText(`Total ${fmt(1800)}`)).toBeInTheDocument();
    clean();
  });

  it("Buy 2 get 1: the option shows the single-unit price; tapping makes the third piece free and the total re-prices", async () => {
    await soldOutStyle();
    await style("zz-tri", "Zed Tri", 1000, { colours: [{ code: "slate", name: "Slate", swatch: "slate" }, { code: "sand", name: "Sand", swatch: "sand" }] });
    await put(sku("zz-tri").id, BANDRA, 5);
    await put(sku("zz-tri", "sand").id, BANDRA, 5);
    await promotionRepo.create({ name: "Zed B2G1", kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["zz-tri"], startsOn: "2026-12-01", endsOn: "2026-12-31" } as never);
    await openTill();
    await ring();
    scan(sku("zz-tri").code);
    scan(sku("zz-tri").code);
    expect(await screen.findByText("Zed Tri · Slate · M × 2")).toBeInTheDocument();
    expect(screen.getByText(`Total ${fmt(2000)}`)).toBeInTheDocument();
    scan(OUT.code);
    const sand = await option("Zed Tri", "M", "Sand");
    expect(sand.textContent).toBe(`Zed Tri · Sand · M, ${fmt(1000)}`);
    fireEvent.click(sand);
    expect(await screen.findByText("Zed Tri · Sand · M × 1")).toBeInTheDocument();
    expect(screen.getByText(`Total ${fmt(2000)}`)).toBeInTheDocument(); // 3 pieces, one free
    clean();
  });
});

describe("S-G.12 suggestion lifecycle", () => {
  async function base() {
    await soldOutStyle();
    await style("zz-one", "Zed One", 1000);
    await put(sku("zz-one").id, BANDRA, 1);
    await style("zz-two", "Zed Two", 1200);
    await put(sku("zz-two").id, BANDRA, 4);
    await openTill();
    await ring();
  }

  it("scanning the same sold-out SKU twice keeps one heading and the same options", async () => {
    await base();
    scan(OUT.code);
    await screen.findByText(HEADING);
    const first = options().map((b) => b.textContent);
    scan(OUT.code);
    await screen.findByText(HEADING);
    expect(screen.getAllByText(HEADING)).toHaveLength(1);
    expect(options().map((b) => b.textContent)).toEqual(first);
    expect(first).toHaveLength(2);
  });

  it("a successful add of another SKU clears the suggestion; scanning the sold-out SKU again brings it back", async () => {
    await base();
    scan(OUT.code);
    await screen.findByText(HEADING);
    scan(sku("zz-two").code);
    expect(await screen.findByText("Zed Two · Slate · M × 1")).toBeInTheDocument();
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
    expect(screen.queryByText("Only 0 ready at this store")).not.toBeInTheDocument();
    scan(OUT.code);
    expect(await screen.findByText(HEADING)).toBeInTheDocument();
  });

  it("basket already holds all the stock: no suggestion, and a shown suggestion is cleared", async () => {
    await base();
    scan(sku("zz-one").code);
    await screen.findByText("Zed One · Slate · M × 1");
    scan(OUT.code);
    await screen.findByText(HEADING);
    scan(sku("zz-one").code); // 1 ready, 1 in the basket
    expect(await screen.findByText("Only 1 ready at this store")).toBeInTheDocument();
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
    expect(screen.getByText("Zed One · Slate · M × 1")).toBeInTheDocument();
  });

  it("a neighbour whose only ready piece is already in the basket is not offered", async () => {
    await base();
    scan(sku("zz-one").code);
    await screen.findByText("Zed One · Slate · M × 1");
    scan(OUT.code);
    await screen.findByText(HEADING);
    expect(screen.queryByRole("button", { name: /^Zed One ·/ })).not.toBeInTheDocument();
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed Two"]);
    clean();
  });

  it("with 4 neighbours, the one fully in the basket drops out and the 4th-nearest takes its place (still 3)", async () => {
    await soldOutStyle();
    for (const [code, name, mrp, qty] of [["zz-a", "Zed A", 1000, 1], ["zz-b", "Zed B", 1100, 2], ["zz-c", "Zed C", 1200, 2], ["zz-d", "Zed D", 1300, 2]] as const) {
      await style(code, name, mrp);
      await put(sku(code).id, BANDRA, qty);
    }
    await openTill();
    await ring();
    scan(OUT.code);
    await screen.findByText(HEADING);
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed A", "Zed B", "Zed C"]);
    fireEvent.click(await option("Zed A")); // the only Zed A piece goes into the basket
    await screen.findByText("Zed A · Slate · M × 1");
    scan(OUT.code);
    await screen.findByText(HEADING);
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed B", "Zed C", "Zed D"]);
    scan(sku("zz-b").code); // 1 of 2 in the basket: Zed B is still offered
    await screen.findByText("Zed B · Slate · M × 1");
    scan(OUT.code);
    await screen.findByText(HEADING);
    expect(options().map((b) => b.textContent?.split(" · ")[0])).toEqual(["Zed B", "Zed C", "Zed D"]);
    clean();
  });

  it("an unknown code does not throw or print undefined while a suggestion is shown", async () => {
    await base();
    scan(OUT.code);
    await screen.findByText(HEADING);
    scan("ENZ-NOPE");
    expect(await screen.findByText("No item with the code ENZ-NOPE")).toBeInTheDocument();
    clean();
  });
});

describe("S-G.12 roles", () => {
  it("the founder at Bandra (first store) gets the suggestion", async () => {
    await soldOutStyle();
    await style("zz-here", "Zed Here", 1000);
    await put(sku("zz-here").id, BANDRA, 2);
    await openTill();
    await ring(FOUNDER);
    scan(OUT.code);
    expect(await option("Zed Here")).toBeInTheDocument();
  });

  it.each([NEHA, ANIL])("%s cannot reach the till, so no suggestion UI", async (u) => {
    await soldOutStyle();
    await openTill();
    renderAs(<TillPage />, u);
    expect(await screen.findByText("You can look at sales but not ring them up.")).toBeInTheDocument();
    expect(screen.queryByLabelText("SKU code")).not.toBeInTheDocument();
    expect(screen.queryByText(HEADING)).not.toBeInTheDocument();
  });
});

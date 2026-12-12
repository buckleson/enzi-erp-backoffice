import { type Page } from "@playwright/test";
import { expect, localDate, pick, signInAs, switchTo, test } from "./flow";

// Plan S-G.21 (wave G, ADR-037, ADR-038, ADR-042): offers at the till with UPI, the e-receipt and a net-price return; a sold-out
// scan with similar items; buy 2 get 1 and early access on web orders; a customer case; the promotions screens.

/** "₹2,969.10" as the till and receipts write money. */
const money = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "14 Dec 2026" for a yyyy-mm-dd date, as the launch messages write it. */
const fullDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** Seeded promotions (src/data/seed/selling/promotions.json) with their absolute dates. */
const PROMOS = {
  enzi10: { id: "promo-enzi10", name: "ENZI10 welcome code", startsOn: "2026-12-01", endsOn: "2027-03-31" },
  tees: { id: "promo-tees-b2g1", name: "Buy 2 get 1 free on tees", startsOn: "2026-12-01", endsOn: "2027-01-31" },
  hoodie: { id: "promo-hoodie-drop", name: "Shift hoodie price drop", startsOn: "2026-12-17", endsOn: "2027-01-17" },
  birthday: { id: "promo-birthday", name: "Member birthday offer", startsOn: "2026-12-01", endsOn: "2027-12-31" },
};
const statusOn = (p: { startsOn: string; endsOn: string }, today: string) => (today < p.startsOn ? "Scheduled" : today > p.endsOn ? "Ended" : "Live");

/**
 * The seed dates are absolute: when a promotion this test needs is not live on the real date, the founder moves its dates
 * through the promotion form (then the caller's user is signed back in).
 */
async function keepLive(page: Page, back: Parameters<typeof switchTo>[1], ...promos: (typeof PROMOS)[keyof typeof PROMOS][]) {
  const today = localDate();
  const stale = promos.filter((p) => statusOn(p, today) !== "Live");
  if (stale.length === 0) return;
  const main = page.getByRole("main");
  await switchTo(page, "Sujith");
  for (const p of stale) {
    await page.goto(`/selling/promotions/edit?id=${p.id}`);
    await expect(async () => {
      await main.getByLabel("Starts on").fill(localDate(-1));
      await expect(main.getByLabel("Starts on")).toHaveValue(localDate(-1), { timeout: 500 });
    }).toPass();
    await main.getByLabel("Ends on").fill(localDate(30));
    await main.getByRole("button", { name: "Save promotion" }).click();
    await expect(page).toHaveURL(/\/selling\/promotions\/?$/);
  }
  await switchTo(page, back);
}

/** Types into the till's customer field until hydration keeps it and the status names the customer. */
async function findTillCustomer(page: Page, phone: string, shows: RegExp) {
  const main = page.getByRole("main");
  await expect(async () => {
    await main.getByLabel("Customer mobile number").fill(phone);
    await main.getByRole("button", { name: "Find customer" }).click();
    await expect(main.getByRole("status").filter({ hasText: shows })).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

/** Opens the demo web-order form and enters the customer; waits for the status line. */
async function startWebOrder(page: Page, phone: string, shows: string) {
  const main = page.getByRole("main");
  await page.goto("/selling/orders/new");
  await expect(main.getByRole("heading", { level: 1, name: "Record a paid web order (demo)" })).toBeVisible();
  await expect(async () => {
    await main.getByLabel("Customer mobile number").fill(phone);
    await expect(main.getByRole("status")).toContainText(shows, { timeout: 1_000 });
  }).toPass();
}

const DIYA = { id: "cus-002", phone: "9800010002", name: "Diya Menon" }; // member, WhatsApp consent
const IRA = { phone: "9800010029", name: "Ira Sengupta" }; // guest (not a member)
const ROHAN = { phone: "9800010007", name: "Rohan Desai" }; // member

test("till at Bandra: ENZI10 + UPI → receipt with MRP struck, the offer and You saved; the member gets an e-receipt; the return credits the net price", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Priya Nair");
  await keepLive(page, "Priya Nair", PROMOS.enzi10);
  await page.goto("/selling/till");
  await expect(main.getByRole("button", { name: "Close the till" })).toBeVisible();

  // 1. A member with WhatsApp consent, one Flex Jogger (MRP ₹3,299, member ₹2,999).
  await findTillCustomer(page, DIYA.phone, new RegExp(`^${DIYA.name} · Member · \\d+ points`));
  await main.getByLabel("SKU code").fill("sku-flex-jogger-charcoal-m");
  await main.getByRole("button", { name: "Add item" }).click();
  await expect(main.getByText("Flex Jogger · Charcoal · M × 1")).toBeVisible();
  await expect(main.getByText(`Total ${money(2999)}`)).toBeVisible();

  // A wrong code is refused and the price stays.
  await main.getByLabel("Offer code").fill("NOPE10");
  await expect(main.getByRole("alert").first()).toBeVisible();
  await expect(main.getByText(`Total ${money(2999)}`)).toBeVisible();

  // 2. ENZI10 takes 10% off the MRP: ₹2,969.10 beats the member price.
  const net = 2969.1;
  await main.getByLabel("Offer code").fill("ENZI10");
  await expect(main.getByText(`Total ${money(net)}`)).toBeVisible();
  await expect(main.getByText(`MRP ${money(3299)} · ${PROMOS.enzi10.name}`)).toBeVisible();

  // 3. Pay all of it by UPI.
  await main.getByRole("button", { name: "Take payment" }).click();
  const tender = page.getByRole("dialog", { name: "Take payment" });
  await expect(tender.getByLabel("Scan to pay (demo)")).toHaveCount(0);
  await tender.getByLabel("UPI (₹)").fill(String(net));
  await expect(tender.getByLabel("Scan to pay (demo)")).toContainText(`enzi@demo-upi · ${money(net)}`);
  await expect(tender.getByRole("status")).toHaveText("Paid in full");
  await tender.getByRole("button", { name: "Complete sale" }).click();
  await expect(page).toHaveURL(/\/selling\/sales\/view\/?\?id=/);
  const receipt = (await main.getByRole("heading", { level: 1 }).textContent())!.trim();
  expect(receipt).toMatch(/^BD-R-\d+$/);
  const saleUrl = page.url();

  // 4. The receipt: MRP struck, the offer, the net price, and what was saved.
  const line = main.getByRole("row").filter({ hasText: "Flex Jogger" });
  await expect(line.locator("s")).toHaveText(`MRP ${money(3299)}`);
  await expect(line).toContainText(PROMOS.enzi10.name);
  await expect(line).toContainText(money(net));
  await expect(main.getByRole("row").filter({ hasText: "You saved" })).toContainText(money(3299 - net));
  await expect(main.getByRole("region", { name: "Payment" })).toContainText(new RegExp(`UPI: ${money(net).replace(/[.]/g, "\\.")} · Ref \\S+ \\(demo\\)`));

  // 5. The e-receipt: one WhatsApp message on the customer, naming this receipt.
  await page.goto(`/selling/customers/view?id=${DIYA.id}`);
  const messages = main.getByRole("listitem").filter({ hasText: `Your receipt ${receipt}` });
  await expect(messages).toHaveCount(1);
  await expect(messages).toContainText("Thanks for shopping at ENZI.");
  await expect(messages).toContainText("WhatsApp");
  // Reopening the sale writes nothing new.
  await page.goto(saleUrl);
  await expect(main.getByRole("heading", { level: 1, name: receipt })).toBeVisible();
  await page.goto(`/selling/customers/view?id=${DIYA.id}`);
  await expect(messages).toHaveCount(1);

  // 6. A counter return credits the net price, not the MRP.
  await page.goto(saleUrl);
  await main.getByRole("button", { name: "Return items" }).click();
  const ret = page.getByRole("dialog", { name: "Return items" });
  await pick(page, ret.getByRole("combobox", { name: "Reason" }), "Too large");
  await ret.getByLabel("Ready (sku-flex-jogger-charcoal-m)").fill("1");
  await ret.getByRole("button", { name: "Refund as store credit" }).click();
  await expect(ret.getByRole("status")).toContainText(`Refunded ${money(net)} as store credit.`);
  await ret.getByRole("button", { name: "Done" }).click();
  await expect(main.getByRole("region", { name: "Returns" })).toContainText(`refunded ${money(net)} as store credit`);
});

test("till: scanning a sold-out SKU offers similar items in stock, and one click adds one", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Priya Nair");
  await page.goto("/selling/till");
  await expect(main.getByRole("button", { name: "Close the till" })).toBeVisible();
  // Pace Tee Ember XXL has none ready at Bandra.
  await main.getByLabel("SKU code").fill("sku-pace-tee-ember-xxl");
  await main.getByRole("button", { name: "Add item" }).click();
  await expect(main.getByText("Only 0 ready at this store")).toBeVisible();
  await expect(main.getByText("Sold out here. Similar:")).toBeVisible();
  const options = main.getByRole("button", { name: / · XXL, ₹[\d,]+\.\d{2}$/ });
  const n = await options.count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);
  // Never the same SKU.
  await expect(main.getByRole("button", { name: /^Pace Tee · Ember · XXL/ })).toHaveCount(0);
  const first = (await options.first().textContent())!.split(",")[0].trim();
  await options.first().click();
  await expect(main.getByText(`${first} × 1`)).toBeVisible();
  await expect(main.getByText("Sold out here. Similar:")).toHaveCount(0);
});

test("web order: buy 2 get 1 on tees prices three Pace Tees at two; a sold-out line suggests similar items", async ({ page }) => {
  test.setTimeout(90_000);
  const main = page.getByRole("main");
  await signInAs(page, "Neha Kulkarni");
  await keepLive(page, "Neha Kulkarni", PROMOS.tees);
  await startWebOrder(page, IRA.phone, `${IRA.name}, guest: MRP applies.`);
  await main.getByLabel("Ship to: name").fill(IRA.name);
  await main.getByLabel("Address line").fill("4 Test Road");
  await main.getByLabel("City").fill("Pune");
  await pick(page, "State", /^MH$/);
  await main.getByLabel("PIN code").fill("411001");

  // A sold-out SKU first: Pace Tee Ember XXL has nothing sellable online.
  await pick(page, "Style", "Pace Tee");
  await pick(page, "Colour", "Ember");
  await pick(page, "Size", /^XXL$/);
  await expect(main.getByText("Sold out. Similar:")).toBeVisible();
  const similar = main.getByRole("button", { name: / · XXL, ₹[\d,]+$/ });
  expect(await similar.count()).toBeGreaterThan(0);
  expect(await similar.count()).toBeLessThanOrEqual(3);
  await expect(main.getByRole("button", { name: /^Pace Tee · Ember · XXL,/ })).toHaveCount(0);
  await similar.first().click();
  await expect(main.getByText("Sold out. Similar:")).toHaveCount(0);

  // Three Bone M tees: the third is free, so the total is two at MRP.
  await pick(page, "Colour", "Bone");
  await pick(page, "Size", /^M$/);
  await main.getByLabel("Quantity").fill("3");
  await expect(main.getByText(/^Order total ₹4,998 \(you save ₹2,499\) · To pay ₹4,998$/)).toBeVisible();
  await expect(main.getByText(/\(was ₹2,499, /)).toBeVisible();
  await pick(page, "Payment method", "UPI");
  await main.getByRole("button", { name: "Payment succeeded (demo)" }).click();
  await expect(page).toHaveURL(/\/selling\/orders\/view\/?\?id=/);
  await expect(main).toContainText("₹4,998");
});

test("early access: a non-member is refused a style before its launch date, with the date; a member can order it", async ({ page }) => {
  test.setTimeout(90_000);
  const main = page.getByRole("main");
  const launch = localDate(1);

  // 1. Sourcing sets Drift Crew to launch tomorrow (members from yesterday).
  await signInAs(page, "Aditi Rao");
  await page.goto("/stock/styles/edit?id=sty-drift-crew");
  await expect(async () => {
    await main.getByLabel("Launch date").fill(launch);
    await expect(main.getByLabel("Launch date")).toHaveValue(launch, { timeout: 500 });
  }).toPass();
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/?$/);

  // 2. A guest is refused, and the message names the launch date.
  await switchTo(page, "Neha Kulkarni");
  await startWebOrder(page, IRA.phone, `${IRA.name}, guest: MRP applies.`);
  await main.getByLabel("Ship to: name").fill(IRA.name);
  await main.getByLabel("Address line").fill("4 Test Road");
  await main.getByLabel("City").fill("Pune");
  await pick(page, "State", /^MH$/);
  await main.getByLabel("PIN code").fill("411001");
  await pick(page, "Style", "Drift Crew");
  await pick(page, "Colour", "Stone");
  await pick(page, "Size", /^M$/);
  const message = `Members only until ${fullDate(launch)}.`;
  await expect(main.getByRole("alert").filter({ hasText: message })).toBeVisible();
  await pick(page, "Payment method", "UPI");
  await main.getByRole("button", { name: "Payment succeeded (demo)" }).click();
  await expect(main.getByText(`Drift Crew: ${message}`)).toBeVisible();
  await expect(page).toHaveURL(/\/selling\/orders\/new/);

  // 3. A member is inside the early-access window: no message.
  await startWebOrder(page, ROHAN.phone, `${ROHAN.name}, member: member prices apply.`);
  await pick(page, "Style", "Drift Crew");
  await pick(page, "Colour", "Stone");
  await pick(page, "Size", /^M$/);
  await expect(main.getByText(/\d+ sellable online/)).toBeVisible();
  await expect(main.getByText(message)).toHaveCount(0);
  await expect(main.getByText(/^Members can order from /)).toHaveCount(0);
});

test("support opens a case from a customer, adds a note and closes it with a resolution", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Neha Kulkarni");
  await page.goto(`/selling/customers/view?id=${DIYA.id}`);
  await main.getByRole("link", { name: "Open a case" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Open a case" })).toBeVisible();
  await expect(main.getByRole("combobox", { name: "Customer" })).toHaveText(DIYA.name);
  await expect(main.getByRole("combobox", { name: "Owner" })).toHaveText("Neha Kulkarni");
  await expect(main.getByLabel("Due")).toHaveValue(localDate(2));
  // No summary is refused.
  await main.getByRole("button", { name: "Open case" }).click();
  await expect(main.getByRole("alert")).toBeVisible();
  await pick(page, "Kind", "Product");
  await main.getByLabel("Summary").fill("Seam came apart after one wash");
  await main.getByRole("button", { name: "Open case" }).click();
  await expect(page).toHaveURL(/\/selling\/cases\/view\/?\?id=/);
  const number = (await main.getByRole("heading", { level: 1 }).textContent())!.trim();
  expect(number).toMatch(/^CS-\d+$/);
  await expect(main.locator("[data-slot=status-pill]").filter({ hasText: /^Open$/ })).toBeVisible();

  await main.getByLabel("Add a note").fill("Asked for photos on WhatsApp");
  await main.getByRole("button", { name: "Add note" }).click();
  const notes = main.getByRole("region", { name: "Notes" });
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await expect(notes).toContainText("Asked for photos on WhatsApp");
  await expect(notes).toContainText("Neha Kulkarni");

  // Closing needs a resolution.
  await main.getByRole("button", { name: "Close case" }).click();
  await expect(main.getByRole("alert")).toBeVisible();
  await main.getByLabel("Resolution").fill("Replacement sent from Bandra");
  await main.getByRole("button", { name: "Close case" }).click();
  await expect(main.getByRole("region", { name: "Resolution" })).toContainText("Replacement sent from Bandra");
  await expect(main.locator("[data-slot=status-pill]").filter({ hasText: /^Closed$/ })).toBeVisible();
  await expect(main.getByRole("button", { name: "Add note" })).toHaveCount(0);

  // It is listed under Closed.
  await page.goto("/selling/cases");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  await main.getByRole("radio", { name: "Closed" }).click();
  await expect(main.getByRole("link", { name: number })).toBeVisible();
});

test("promotions: the founder sees the seeded offers with their status and can edit; the store manager sees them read-only", async ({ page }) => {
  const main = page.getByRole("main");
  const today = localDate();
  const check = async (editable: boolean) => {
    await page.goto("/selling/promotions");
    await expect(main.getByRole("heading", { level: 1, name: "Promotions" })).toBeVisible();
    for (const p of Object.values(PROMOS)) {
      const row = main.getByRole("row").filter({ hasText: p.name });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(statusOn(p, today));
      await expect(row.getByRole("link", { name: p.name })).toHaveCount(editable ? 1 : 0);
    }
    await expect(main.getByRole("link", { name: "Add a promotion" })).toHaveCount(editable ? 1 : 0);
  };
  await signInAs(page, "Sujith");
  await check(true);
  // The Live chip lists only live ones.
  await main.getByRole("radio", { name: "Live" }).click();
  const live = Object.values(PROMOS).filter((p) => statusOn(p, today) === "Live");
  await expect(main.getByText(`${live.length} of 4 promotions`)).toBeVisible();

  await switchTo(page, "Priya Nair");
  await check(false);
  await page.goto(`/selling/promotions/edit?id=${PROMOS.enzi10.id}`);
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Save promotion" })).toHaveCount(0);
});

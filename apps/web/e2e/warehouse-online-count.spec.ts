import { type Page } from "@playwright/test";
import { expect, pick, switchTo, signInAs, test } from "./flow";

// Plan S4.5.1 (ADR-035): online orders → "Start picking" → confirm picked → pack (invoice) → a manifest filled by scanning the
// shipment number → "Close and hand over (demo)" → shipped. Handheld count: /m/count on a count in progress, blind, bin then items,
// "Save counted"; then submit on the desktop and approve.

/** The value next to a label in a detail panel. */
const detailOf = (page: Page, label: string) => page.getByRole("main").locator("dt", { hasText: new RegExp(`^${label.replace(".", "\\.")}$`) }).locator("xpath=following-sibling::dd[1]");

test("online picks: start picking, confirm picked, pack, scan onto a manifest, close and hand over: the shipment is shipped", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  const detail = (label: string) => detailOf(page, label);
  await signInAs(page, "Rajesh Patil");
  await page.goto("/warehouse/order-picks");
  await expect(main.getByRole("heading", { level: 1, name: "Online order picks" })).toBeVisible();

  // The first paid order waiting to be picked.
  const start = main.getByRole("button", { name: "Start picking" });
  await expect(start).toBeDisabled();
  const tick = main.getByRole("checkbox", { name: /^Pick / }).first();
  const order = (await tick.getAttribute("aria-label"))!.replace("Pick ", "");
  await tick.check();
  await start.click();
  await expect(main.getByRole("checkbox", { name: `Pick ${order}` })).toHaveCount(0);

  // Its rows on the combined pick list carry the new shipment number.
  const list = main.getByRole("table", { name: "Combined pick list" });
  const rows = list.getByRole("row").filter({ hasText: order });
  await expect(rows.first()).toBeVisible();
  const shipment = (await rows.first().getByRole("cell").nth(3).textContent())!.trim();
  expect(shipment).toMatch(/^SHP-\d{6}$/);
  for (const row of await rows.all()) await row.getByRole("button", { name: new RegExp(`^Picked ${shipment} `) }).click();
  await main.getByRole("button", { name: "Confirm picked" }).click();
  await expect(list.getByRole("row").filter({ hasText: order })).toHaveCount(0);

  // Pack it: the invoice is made.
  await main.getByRole("button", { name: `Pack ${shipment}` }).click();
  await expect(main.getByRole("button", { name: `Pack ${shipment}` })).toHaveCount(0);
  await page.goto("/selling/shipments");
  await main.getByRole("link", { name: shipment, exact: true }).click();
  await expect(main.getByRole("heading", { level: 1, name: shipment })).toBeVisible();
  await expect(main.getByText("Packed", { exact: true })).toBeVisible();
  await expect(detail("Invoice").getByRole("link")).toHaveText(/^[A-Z]{2}-W-\d{4}-\d{6}$/);
  await expect(detail("Carrier")).toHaveText("—");
  const shipmentUrl = page.url();

  // A Blue Dart manifest; the shipment is added by scanning its number (twice is a no-op, an unknown number is refused).
  await page.goto("/warehouse/manifests");
  await pick(page, "Courier", "Blue Dart (demo)");
  await main.getByRole("button", { name: "New manifest" }).click();
  const link = main.getByRole("link", { name: /^MAN-\d{4,}$/ });
  await expect(link).toHaveCount(1);
  await link.click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/^MAN-\d{4,}$/);
  const close = main.getByRole("button", { name: "Close and hand over (demo)" });
  await expect(close).toBeDisabled(); // nothing on it yet
  const scan = main.getByRole("textbox", { name: "Shipment number" });
  await scan.fill("SHP-999999");
  await scan.press("Enter");
  await expect(main.getByRole("alert")).toBeVisible();
  await scan.fill(shipment.toLowerCase());
  await scan.press("Enter");
  await expect(main.getByRole("link", { name: shipment, exact: true })).toBeVisible();
  await scan.fill(shipment);
  await scan.press("Enter");
  await expect(main.getByRole("link", { name: shipment, exact: true })).toHaveCount(1);
  await close.click();
  await expect(main.getByText(/^Closed /)).toBeVisible();
  await expect(main.getByRole("textbox", { name: "Shipment number" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^Remove / })).toHaveCount(0);

  // The shipment is shipped with the courier and a demo airway bill.
  await page.goto(shipmentUrl);
  await expect(main.getByText("Shipped", { exact: true }).first()).toBeVisible();
  await expect(detail("Carrier")).toHaveText("Blue Dart");
  await expect(detail("Tracking no.")).toHaveText(/^DEMO-AWB-/);
  await expect(detail("Shipped on")).not.toHaveText("—");
});

test("handheld count: /m/count is blind, takes a bin then items, saves; the desktop submits and Sujith approves", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  const SKU = "Pace Tee · Ember · M";
  const code = "ENZ-SS27-PACE-TEE-EMBER-M";

  // A section count of the returns zone at Bhiwandi, started on the desktop: in progress, nothing ready is expected there.
  await signInAs(page, "Rajesh Patil");
  await page.goto("/stock/counts/new");
  await pick(page, "Place", "Bhiwandi warehouse");
  await pick(page, "Counter", "Rajesh Patil");
  await main.getByRole("checkbox", { name: "Returns and inspection" }).check();
  await main.getByRole("button", { name: "Plan count" }).click();
  await expect(page).toHaveURL(/\/stock\/counts\/view\/?\?id=/);
  const countUrl = page.url();
  const number = (await main.getByRole("heading", { level: 1 }).textContent())!.trim();
  expect(number).toMatch(/^CNT-\d{6}$/);
  await main.getByRole("button", { name: "Start counting" }).click();
  await expect(main.getByRole("button", { name: "Submit count" })).toBeVisible();

  // The handheld lists it; opening it shows no expected quantity.
  await page.goto("/m");
  await main.getByRole("link", { name: "Count", exact: true }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Count stock" })).toBeVisible();
  await main.getByRole("button", { name: `${number} · Bhiwandi warehouse` }).click();
  await expect(main.getByRole("heading", { level: 1, name: number })).toBeVisible();
  await expect(main.getByText(/expected/i)).toHaveCount(0);
  const scan = main.getByRole("textbox", { name: "Scan a bin or an item" });
  const banner = main.getByRole("alert");
  const send = async (c: string) => {
    await scan.fill(c);
    await scan.press("Enter");
    await expect(scan).toHaveValue("");
  };
  await expect(main.getByText("No bin chosen yet")).toBeVisible();
  // An item before a bin, a bin outside the count, and an unknown code are refused.
  await send(code);
  await expect(banner).toHaveText("Scan a bin first");
  await send("A-01-01");
  await expect(banner).toHaveText("That bin is not part of this count");
  await send("NOT-A-CODE");
  await expect(banner).toHaveText("Unknown code");
  await expect(main.getByText("No bin chosen yet")).toBeVisible();

  // Bin, then three pieces, one taken back with "One fewer": 2 counted.
  await send("r-01-04");
  await expect(main.getByText("Bin R-01-04", { exact: true })).toBeVisible();
  await expect(banner).toHaveCount(0);
  for (let i = 0; i < 3; i++) await send(code);
  const item = main.getByRole("listitem").filter({ hasText: SKU });
  await expect(item).toContainText("3");
  await main.getByRole("button", { name: `One fewer ${SKU}` }).click();
  await expect(item.locator(".font-mono")).toHaveText("2");
  await main.getByRole("button", { name: "Save counted" }).click();
  await expect(main.getByRole("status")).toHaveText("Saved");

  // Desktop: the count holds the handheld's line; submit it.
  await page.goto(countUrl);
  await expect(main.getByRole("spinbutton", { name: `Counted ${SKU}`, exact: true })).toHaveValue("2");
  await main.getByRole("button", { name: "Submit count" }).click();
  await expect(main.getByText("Submitted", { exact: true }).first()).toBeVisible();
  await expect(main.getByRole("button", { name: "Approve count" })).toHaveCount(0); // the warehouse does not approve
  await page.goto("/m/count");
  await expect(main.getByRole("button", { name: `${number} · Bhiwandi warehouse` })).toHaveCount(0);

  await page.goto(countUrl); // the handheld has no sidebar to switch from
  // Sujith reviews and approves: one line differs (0 expected, 2 counted).
  await switchTo(page, "Sujith");
  await page.goto(countUrl);
  await main.getByRole("button", { name: "Start review" }).click();
  await main.getByRole("button", { name: "Approve count" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("1 line differs. Each one posts a stock correction to the ledger.");
  await confirm.getByRole("button", { name: "Approve and post" }).click();
  await expect(main.getByText("Approved", { exact: true }).first()).toBeVisible();
  await page.goto("/stock/sku/view?id=sku-pace-tee-ember-m&place=loc-bhiwandi&state=ready");
  const history = main.getByRole("table", { name: /movements, newest first$/ });
  const correction = history.getByRole("row").filter({ hasText: number });
  await expect(correction.getByRole("cell").nth(0)).toHaveText("Count correction");
  await expect(correction.getByRole("cell").nth(1)).toHaveText(/^\+?2$/);
});

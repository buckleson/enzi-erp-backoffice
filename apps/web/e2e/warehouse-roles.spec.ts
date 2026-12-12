import { type Page } from "@playwright/test";
import { expect, signInAs, test } from "./flow";

// Plan S4.5.1 roles (ADR-035): the store user has only the receive and count handheld screens and no Warehouse menu; the auditor
// reads the Warehouse pages with no action buttons; qc sees the inspection work.

/** Every Warehouse action a button or link can start. Read-only users must see none of them. */
const ACTIONS =
  /^(Record an arrival|Record arrival|Receive goods|Accept suggestion|Other bin|New batch|Create batch|Confirm picked|Dispatch all|Add carton|Save cartons|Start picking|Picked |Short |Pack SHP|New manifest|Close and hand over|Remove )/;

const WAREHOUSE_PAGES = [
  "/warehouse",
  "/warehouse/tasks",
  "/warehouse/arrivals",
  "/warehouse/arrivals/view?id=arr-seed-1",
  "/warehouse/putaway",
  "/warehouse/transfer-batches",
  "/warehouse/order-picks",
  "/warehouse/manifests",
  "/warehouse/reports",
];

async function expectNoActions(page: Page, url: string) {
  const main = page.getByRole("main");
  await page.goto(url);
  // A page header, or the look-only notice that some pages show instead of their form.
  await expect(main.getByRole("heading").or(main.getByText("You can view this but not change it.")).first()).toBeVisible();
  await expect(main.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(main.getByText("You don't have access to Warehouse.")).toHaveCount(0);
  await expect(main.getByRole("button", { name: ACTIONS })).toHaveCount(0);
  await expect(main.getByRole("link", { name: ACTIONS })).toHaveCount(0);
  await expect(main.getByRole("spinbutton")).toHaveCount(0);
  await expect(main.getByRole("checkbox")).toHaveCount(0);
}

test("the store user has only Receive and Count on the handheld, no Warehouse menu, and no Warehouse page", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Priya Nair");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: /^Today/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: /^Warehouse/ })).toHaveCount(0);
  await expect(nav.getByRole("button", { name: /^Warehouse/ })).toHaveCount(0);

  await page.goto("/m");
  const screens = main.getByRole("link", { name: /^(Receive transfer|Put away|Pick|Count)$/ });
  await expect(screens).toHaveText(["Receive transfer", "Count"]);
  // Typing the other handheld URLs gives a refusal, not a screen.
  await page.goto("/m/pick");
  await expect(main.getByText("You can't pick.")).toBeVisible();
  await page.goto("/m/putaway");
  await expect(main.getByText("You can't put stock away here.")).toBeVisible();
  await expect(main.getByRole("textbox")).toHaveCount(0);

  for (const url of ["/warehouse", "/warehouse/putaway", "/warehouse/transfer-batches", "/warehouse/arrivals"]) {
    await page.goto(url);
    await expect(main.getByText("You don't have access to Warehouse.")).toBeVisible();
    await expect(main.getByRole("button", { name: ACTIONS })).toHaveCount(0);
  }
});

test("the auditor reads every Warehouse page with no action button", async ({ page }) => {
  test.setTimeout(90_000);
  const main = page.getByRole("main");
  await signInAs(page, "Anil Mehta");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Warehouse/ }).first()).toBeVisible();
  for (const url of WAREHOUSE_PAGES) await test.step(url, () => expectNoActions(page, url));
  // Online picks and put away say they are look-only.
  await page.goto("/warehouse/order-picks");
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await page.goto("/warehouse/putaway");
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  // Typed URLs of the forms give the read-only notice, not a form.
  await page.goto("/warehouse/arrivals/new");
  await expect(main.getByText("You cannot record an arrival.")).toBeVisible();
  await page.goto("/warehouse/transfer-batches/new");
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Create batch" })).toHaveCount(0);
  // The handheld has no screen for the auditor.
  await page.goto("/m");
  await expect(main.getByRole("link", { name: /^(Receive transfer|Put away|Pick|Count)$/ })).toHaveCount(0);
});

// Control for the auditor test: the warehouse user does see these actions, so the label list is the real one.
test("the warehouse user sees the actions the auditor does not", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Rajesh Patil");
  const shows = async (url: string, name: string) => {
    await page.goto(url);
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(main.getByRole("button", { name: ACTIONS }).or(main.getByRole("link", { name: ACTIONS })).filter({ hasText: name }).first()).toBeVisible();
  };
  await shows("/warehouse/arrivals", "Record an arrival");
  await shows("/warehouse/arrivals/view?id=arr-seed-1", "Receive goods");
  await shows("/warehouse/putaway", "Accept suggestion");
  await shows("/warehouse/transfer-batches", "New batch");
  await shows("/warehouse/order-picks", "Start picking");
  await shows("/warehouse/manifests", "New manifest");
});

test("qc sees the inspection work in My tasks and can release it; it cannot put away", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Meera Iyer");
  await page.goto("/warehouse/tasks");
  await expect(main.getByRole("heading", { level: 1, name: "My tasks" })).toBeVisible();
  const task = main.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Stock awaiting inspection" }) });
  await expect(task).toContainText(/\d+ pieces/);
  expect(Number((await task.textContent())!.match(/(\d+) pieces/)![1])).toBeGreaterThan(0);
  // Only the inspection work: no picking, packing or put-away tasks for qc.
  await expect(main.getByRole("link", { name: /^(Pieces to put away|Online orders to pick|Arrivals to receive|Pick TB-)/ })).toHaveCount(0);
  await task.getByRole("link", { name: "Stock awaiting inspection" }).click();
  await expect(page).toHaveURL(/\/stock\/inspection\/?$/);
  await expect(main.getByRole("button", { name: /^Pass / }).first()).toBeVisible();
  // Put away is look-only for qc.
  await page.goto("/warehouse/putaway");
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Accept suggestion" })).toHaveCount(0);
});

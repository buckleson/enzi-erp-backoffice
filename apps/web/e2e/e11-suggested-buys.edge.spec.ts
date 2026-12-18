import type { Page } from "@playwright/test";
import { currentStep, expect, reload, signInAs, test } from "./flow";
import { fillStable } from "./money";

// E11.8 edge cases a real browser shows on the production build: created POs and the bought lines survive a reload,
// tick and create by keyboard only, a real double-click creates once, the draft opens and is listed, removing a level
// drops its line, the levels page is read-only for the designer, the Buying nav order, and no console errors.
// Each test starts from the seed. The suite has no axe helper (fixtures.ts only resets storage), so no axe run here.

const LIST = "/buying/suggested-buys";
const PO_STORE = "enzi:v2:purchase-orders";
const LEVEL_STORE = "enzi:v1:buying-reorder-levels";
const TEE = "GAR-PACE-TEE";

async function openList(page: Page) {
  const main = page.getByRole("main");
  await page.goto(LIST);
  await expect(main.getByRole("heading", { level: 1, name: "Suggested buys" })).toBeVisible();
  await expect(main.getByText(/\d+ lines? to buy\./)).toBeVisible();
}

const rowOf = (page: Page, code: string) => page.getByRole("main").getByRole("row").filter({ hasText: code });
const tick = (page: Page, code: string) => page.getByRole("main").getByRole("checkbox", { name: `Select ${code} for Bhiwandi warehouse` });

/** The purchase orders saved in local storage that were created at or after `since` (ISO). */
async function posSince(page: Page, since: string) {
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), PO_STORE);
  const rows = (raw ? JSON.parse(raw) : []) as { id: string; number: string; status: string; createdAt?: string; supplierId?: string }[];
  return rows.filter((r) => (r.createdAt ?? "") >= since);
}

test("created POs and the gone lines survive a reload; the POs are in local storage", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await openList(page);
  await expect(main.getByText("5 lines to buy.")).toBeVisible();
  const since = new Date(Date.now() - 1_000).toISOString();

  await tick(page, TEE).check();
  await main.getByRole("button", { name: "Create POs" }).click();
  const made = main.getByRole("status").filter({ hasText: "Draft purchase orders:" });
  await expect(made.getByRole("link")).toHaveCount(1);
  const number = /PO-[A-Z]+-\d+/.exec((await made.getByRole("link").textContent())!)![0];
  await expect(main.getByText("4 lines to buy.")).toBeVisible();

  await reload(page);
  await expect(main.getByText("4 lines to buy.")).toBeVisible();
  await expect(rowOf(page, TEE)).toHaveCount(0);
  for (const code of ["FAB-JER-EMB", "FAB-TRY-CHA", "LBL-WOV-MAIN", "PKG-POLY-M"]) await expect(rowOf(page, code)).toHaveCount(1);
  // Nothing stays ticked after the reload, so Create POs is disabled.
  await expect(main.getByRole("button", { name: "Create POs" })).toBeDisabled();

  const saved = await posSince(page, since);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ number, status: "draft" });
});

test("keyboard only: Tab to a line's checkbox, Space ticks it, Tab back to Create POs, Enter creates one PO", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await openList(page);
  const create = main.getByRole("button", { name: "Create POs" });
  await expect(create).toBeDisabled();

  // Start in the table search box and Tab forward until a row checkbox has focus.
  await main.getByRole("searchbox", { name: "Search the table" }).focus();
  let label = "";
  for (let i = 0; i < 40 && !label.startsWith("Select "); i++) {
    await page.keyboard.press("Tab");
    label = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
  }
  expect(label).toMatch(/^Select \S+ for Bhiwandi warehouse$/);
  const code = /^Select (\S+) for/.exec(label)![1]!;
  const box = main.getByRole("checkbox", { name: label });
  await expect(box).toBeFocused();
  await expect(box).not.toBeChecked();
  await page.keyboard.press("Space");
  await expect(box).toBeChecked();
  await expect(create).toBeEnabled();

  // Create POs sits in the page header, before the table: Shift+Tab back to it.
  let onCreate = false;
  for (let i = 0; i < 60 && !onCreate; i++) {
    await page.keyboard.press("Shift+Tab");
    onCreate = await create.evaluate((el) => el === document.activeElement);
  }
  await expect(create).toBeFocused();
  await page.keyboard.press("Enter");

  const made = main.getByRole("status").filter({ hasText: "Draft purchase orders:" });
  await expect(made.getByRole("link")).toHaveCount(1);
  await expect(main.getByText("4 lines to buy.")).toBeVisible();
  await expect(rowOf(page, code)).toHaveCount(0);
});

test("a real double-click on Create POs creates the PO once", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await openList(page);
  const since = new Date(Date.now() - 1_000).toISOString();

  await tick(page, TEE).check();
  await main.getByRole("button", { name: "Create POs" }).dblclick();

  const made = main.getByRole("status").filter({ hasText: "Draft purchase orders:" });
  await expect(made.getByRole("link")).toHaveCount(1);
  await expect(main.getByText("4 lines to buy.")).toBeVisible();
  // Give a late second run time to land, then count what was saved.
  await page.waitForTimeout(1_000);
  expect(await posSince(page, since)).toHaveLength(1);
  await expect(made.getByRole("link")).toHaveCount(1);
  await expect(main.getByRole("alert")).toHaveCount(0);
});

test("the created PO opens from its link as a Draft and is listed on Purchase orders", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await openList(page);

  await tick(page, TEE).check();
  await main.getByRole("button", { name: "Create POs" }).click();
  const link = main.getByRole("status").filter({ hasText: "Draft purchase orders:" }).getByRole("link");
  await expect(link).toHaveCount(1);
  await expect(link).toContainText("Kavya Apparels Tiruppur");
  const number = /PO-[A-Z]+-\d+/.exec((await link.textContent())!)![0];

  await link.click();
  await expect(page).toHaveURL(/\/buying\/purchase-orders\/view\/?\?id=[^&]+$/);
  await reload(page);
  await expect(main.getByText(number, { exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/Kavya Apparels Tiruppur/);
  await expect(currentStep(page)).toHaveText("Draft");

  await page.goto("/buying/purchase-orders");
  // The default group leaves drafts out; the Draft group counts and lists it.
  const drafts = main.getByRole("radio", { name: /^Draft \d+$/ });
  await expect(drafts).toHaveAccessibleName(/^Draft [1-9]\d*$/);
  await drafts.click();
  // Both the group and the search write the URL: let the group land before typing.
  await expect(drafts).toBeChecked();
  await expect(page).toHaveURL(/group=draft/);
  await fillStable(page.getByRole("searchbox", { name: "Search purchase orders" }), number);
  const row = main.getByRole("row").filter({ has: page.getByRole("cell", { name: number }) });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Draft");
  await expect(row).toContainText("Kavya Apparels Tiruppur");
});

test("removing a reorder level drops its line from Suggested buys, also after a reload", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await openList(page);
  await expect(rowOf(page, "FAB-JER-EMB")).toHaveCount(1);

  await main.getByRole("link", { name: "Reorder levels" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Reorder levels" })).toBeVisible();
  const remove = main.getByRole("button", { name: "Remove FAB-JER-EMB at Bhiwandi warehouse" });
  const confirm = page.getByRole("alertdialog", { name: "Remove the level for FAB-JER-EMB at Bhiwandi warehouse?" });
  await expect(async () => {
    if (!(await confirm.isVisible())) await remove.click();
    await expect(confirm).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await confirm.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(confirm).toBeHidden();
  await expect(main.getByRole("row").filter({ hasText: "FAB-JER-EMB" })).toHaveCount(0);

  const levels = JSON.parse((await page.evaluate((key) => window.localStorage.getItem(key), LEVEL_STORE))!) as { id: string }[];
  expect(levels.map((l) => l.id)).not.toContain("rl-000001");

  await openList(page);
  await expect(main.getByText("4 lines to buy.")).toBeVisible();
  await expect(rowOf(page, "FAB-JER-EMB")).toHaveCount(0);
  await reload(page);
  await expect(main.getByText("4 lines to buy.")).toBeVisible();
  await expect(rowOf(page, "FAB-JER-EMB")).toHaveCount(0);
});

test("Kabir (designer) sees Reorder levels read-only: rows, no Add, Edit or Remove", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Kabir Menon");
  await page.goto(`${LIST}/levels`);
  await expect(main.getByRole("heading", { level: 1, name: "Reorder levels" })).toBeVisible();
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await expect(main.getByRole("row").filter({ hasText: "FAB-JER-EMB" })).toHaveCount(1);
  await expect(main.getByRole("row").filter({ hasText: "FAB-TWL-SAG" })).toHaveCount(1);
  await expect(main.getByRole("button", { name: "Add level" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^(Edit|Remove) / })).toHaveCount(0);
  await expect(main.getByRole("columnheader", { name: "Actions" })).toHaveCount(0);
});

test("Buying nav: Suggested buys sits right after Requisitions and opens the page", async ({ page }) => {
  await signInAs(page, "Aditi Rao");
  const sidebar = page.getByRole("navigation", { name: "Main" });
  await sidebar.getByRole("link", { name: "Buying" }).click();
  const item = sidebar.getByRole("link", { name: "Suggested buys", exact: true });
  await expect(item).toBeVisible();

  const labels = (await sidebar.getByRole("link").allTextContents()).map((t) => t.trim());
  const at = labels.indexOf("Suggested buys");
  expect(at).toBeGreaterThan(0);
  expect(labels[at - 1]).toBe("Requisitions");
  expect(labels[at + 1]).toBe("Quotes");

  await item.click();
  await expect(page).toHaveURL(/\/buying\/suggested-buys\/?$/);
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Suggested buys" })).toBeVisible();
  await expect(item).toHaveAttribute("aria-current", "page");
});

test("no console errors on Suggested buys and Reorder levels while ticking and creating a PO", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  await openList(page);
  await tick(page, TEE).check();
  await main.getByRole("button", { name: "Create POs" }).click();
  await expect(main.getByRole("status").filter({ hasText: "Draft purchase orders:" }).getByRole("link")).toHaveCount(1);
  await page.goto(`${LIST}/levels`);
  await expect(main.getByRole("heading", { level: 1, name: "Reorder levels" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Add level" })).toBeEnabled();

  expect(errors).toEqual([]);
});

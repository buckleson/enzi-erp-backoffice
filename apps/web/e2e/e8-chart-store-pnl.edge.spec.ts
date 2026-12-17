import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, localDate, pick, reload, signInAs, test } from "./flow";
import { amountOf, fillStable } from "./money";

// E8.9 edge cases a real browser shows on the production build (ADR-068): deep links with and without the trailing slash,
// the chart surviving a reload, bring back under a retired heading, one refusal naming two bad journal lines, the store P&L
// CSV and period switch, the Add account dialog by keyboard, and no console errors. Each test starts from the seed.

const STORE = "enzi:v1:money-accounts";

/** Narrows the chart table to one search term and waits for the first matching row. */
async function searchChart(page: Page, term: string) {
  const main = page.getByRole("main");
  await fillStable(main.getByRole("searchbox", { name: "Search the table" }), term);
  await expect(main.getByRole("row").filter({ hasText: term }).first()).toBeVisible();
}

/** The chart row whose Code cell is exactly `code`. */
const chartRow = (page: Page, code: string) =>
  page.getByRole("main").getByRole("row").filter({ has: page.getByRole("cell", { name: code, exact: true }) });

/** Opens the chart and waits until finance can act on it. */
async function openChart(page: Page) {
  const main = page.getByRole("main");
  await page.goto("/money/books/chart");
  await expect(main.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Add account" })).toBeEnabled();
}

/** Retires one account through its row button and the confirm dialog; the row then reads Retired. */
async function retire(page: Page, code: string, name: string) {
  await searchChart(page, code);
  await page.getByRole("main").getByRole("button", { name: `Retire ${code} ${name}` }).click();
  await page.getByRole("alertdialog", { name: `Retire ${code} ${name}?` }).getByRole("button", { name: "Retire", exact: true }).click();
  await expect(chartRow(page, code)).toContainText("Retired");
}

/** Posts Dr 6310 Store rent ₹50,000 at Mumbai Bandra / Cr 1100 Bank in the India book, dated today. */
async function postStoreRent(page: Page) {
  const main = page.getByRole("main");
  await page.goto("/money/journals/manual");
  await expect(main.getByRole("heading", { level: 1, name: "New manual journal" })).toBeVisible();
  await pick(page, main.getByRole("combobox", { name: "Company" }), "ENZI India");
  await fillStable(main.getByLabel("Memo", { exact: true }), "E2E edge store rent");
  await pick(page, "Account 1", "6310 Store rent");
  await pick(page, "Store 1", "Mumbai Bandra");
  await fillStable(main.getByLabel("Amount (INR)").first(), "50000");
  await pick(page, "Account 2", "1100 Bank");
  await pick(page, main.locator("#mj-side-1"), "Credit");
  await fillStable(main.getByLabel("Amount (INR)").nth(1), "50000");
  await main.getByRole("button", { name: "Post journal" }).click();
  await expect(page).toHaveURL(/\/money\/journals\/view\/?\?id=JE-IN-/);
}

/** The amount in one row of a table, in the column whose header starts with `column`. */
async function cell(table: ReturnType<Page["locator"]>, row: string, column: string) {
  const headers = (await table.getByRole("columnheader").allTextContents()).map((h) => h.trim());
  const at = headers.findIndex((h) => h.startsWith(column));
  expect(at).toBeGreaterThan(0);
  const text = await table.getByRole("row").filter({ has: table.page().getByRole("rowheader", { name: row, exact: true }) }).getByRole("cell").nth(at - 1).textContent();
  return amountOf(text!);
}

test("deep links to the chart and to the store P&L load on a fresh page, with and without the trailing slash", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");

  for (const path of ["/money/books/chart/", "/money/books/chart"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(main.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
    await expect(main.getByRole("table", { name: "Chart of accounts" })).toBeVisible();
  }
  await reload(page);
  await expect(main.getByRole("table", { name: "Chart of accounts" })).toBeVisible();

  // The report chip survives the slash redirect: the query string is kept and Store P&L is the current report.
  for (const path of ["/money/reports/?report=store-pnl", "/money/reports?report=store-pnl"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page).toHaveURL(/\/money\/reports\/?\?report=store-pnl$/);
    await expect(main.getByRole("link", { name: "Store P&L" })).toHaveAttribute("aria-current", "page");
    // Nothing is seeded in the journals, so the store report shows its empty state rather than another report.
    await expect(main.getByText("Nothing posted yet", { exact: true })).toBeVisible();
    await expect(main.locator('[aria-label="Profit and loss IN"]')).toHaveCount(0);
  }
});

test("an added account survives a reload, sits under its heading in the tree and is saved in local storage", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await openChart(page);

  const dialog = page.getByRole("dialog", { name: "Add account" });
  await expect(async () => {
    if (!(await dialog.isVisible())) await main.getByRole("button", { name: "Add account" }).click();
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await fillStable(dialog.getByLabel("Code", { exact: true }), "6340");
  await fillStable(dialog.getByLabel("Name", { exact: true }), "Store security");
  await pick(page, dialog.getByRole("combobox", { name: "Heading" }), "6300 Store running costs");
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();

  await reload(page);
  await searchChart(page, "63");
  await expect(chartRow(page, "6340")).toContainText("Store security");
  await expect(chartRow(page, "6340")).toContainText("6300 Store running costs");
  await expect(chartRow(page, "6340")).toContainText("Active");
  // Tree order: the new child follows its siblings under 6300, before the next heading.
  const codes = (await main.getByRole("table", { name: "Chart of accounts" }).getByRole("row").allTextContents()).map((t) => /^\s*(\d{4})/.exec(t)?.[1]).filter(Boolean);
  expect(codes.indexOf("6340")).toBe(codes.indexOf("6330") + 1);

  const saved = await page.evaluate((key) => window.localStorage.getItem(key), STORE);
  const row = (JSON.parse(saved!) as { code: string; parentId?: string; status: string; name: string }[]).find((r) => r.code === "6340");
  expect(row).toMatchObject({ name: "Store security", parentId: "acc-6300", status: "active" });
});

test("a heading with an active child cannot retire; once its children and it are retired, a child cannot come back under it", async ({ page }) => {
  test.setTimeout(150_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await openChart(page);

  await retire(page, "6310", "Store rent");
  await retire(page, "6320", "Store staff salaries");

  // One active child left: the heading is refused.
  await searchChart(page, "6300");
  await main.getByRole("button", { name: "Retire 6300 Store running costs" }).click();
  await page.getByRole("alertdialog", { name: "Retire 6300 Store running costs?" }).getByRole("button", { name: "Retire", exact: true }).click();
  await expect(main.getByRole("alert")).toHaveText("6300 Store running costs still has active accounts under it. Retire them first.");
  await expect(chartRow(page, "6300")).toContainText("Active");

  await retire(page, "6330", "Store electricity");
  await retire(page, "6300", "Store running costs");
  await expect(main.getByRole("alert")).toHaveCount(0);

  // Bring back 6310 under the retired heading: refused with the exact sentence, 6310 stays retired.
  await searchChart(page, "6310");
  await main.getByRole("button", { name: "Bring back 6310 Store rent" }).click();
  await expect(main.getByRole("alert")).toHaveText("6300 Store running costs is retired; bring it back first.");
  await expect(chartRow(page, "6310")).toContainText("Retired");

  // The other side of the rule: heading first, then the child comes back.
  await searchChart(page, "6300");
  await main.getByRole("button", { name: "Bring back 6300 Store running costs" }).click();
  await expect(chartRow(page, "6300")).toContainText("Active");
  await searchChart(page, "6310");
  await main.getByRole("button", { name: "Bring back 6310 Store rent" }).click();
  await expect(chartRow(page, "6310")).toContainText("Active");
  await expect(main.getByRole("alert")).toHaveCount(0);

  // The refusal is not saved: after a reload 6310 and 6300 are active, 6320 still retired.
  await reload(page);
  await searchChart(page, "63");
  await expect(chartRow(page, "6300")).toContainText("Active");
  await expect(chartRow(page, "6310")).toContainText("Active");
  await expect(chartRow(page, "6320")).toContainText("Retired");
});

test("a manual journal with two bad lines gets one refusal naming both lines, and nothing posts", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await page.goto("/money/journals/manual");
  await expect(main.getByRole("heading", { level: 1, name: "New manual journal" })).toBeVisible();
  await pick(page, main.getByRole("combobox", { name: "Company" }), "ENZI India");

  // The picker already blocks headings, so the bad lines are made through stored data after picking.
  const account1 = page.getByRole("combobox", { name: "Account 1" });
  await expect(async () => {
    if (!(await page.getByRole("listbox").isVisible())) await account1.click();
    await expect(page.getByRole("option", { name: "6310 Store rent" })).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(page.getByRole("option", { name: "6300 Store running costs" })).toHaveCount(0);
  await page.getByRole("option", { name: "6310 Store rent" }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await fillStable(main.getByLabel("Amount (INR)").first(), "100");
  await pick(page, "Account 2", "6320 Store staff salaries");
  await pick(page, main.locator("#mj-side-1"), "Credit");
  await fillStable(main.getByLabel("Amount (INR)").nth(1), "100");
  await expect(main.getByTestId("mj-totals")).toHaveText("Debit 100.00 · Credit 100.00 · Balanced");

  // Another tab retires 6310 and puts 6330 under 6320 (6320 becomes a heading) in the shared chart.
  const seed = JSON.parse(readFileSync(new URL("../src/data/seed/money/accounts.json", import.meta.url), "utf8")) as Record<string, unknown>[];
  await page.evaluate(
    ({ key, seed }) => {
      const raw = window.localStorage.getItem(key);
      const at = "2026-01-01T00:00:00.000Z";
      const rows = (raw ? JSON.parse(raw) : seed.map((r) => ({ ...r, createdAt: at, updatedAt: at }))) as { code: string; status: string; parentId?: string }[];
      for (const r of rows) {
        if (r.code === "6310") r.status = "retired";
        if (r.code === "6330") r.parentId = "acc-6320";
      }
      window.localStorage.setItem(key, JSON.stringify(rows));
    },
    { key: STORE, seed },
  );

  await main.getByRole("button", { name: "Post journal" }).click();
  const alert = main.getByRole("alert");
  await expect(alert).toHaveText("Line 1: 6310 Store rent is retired. Line 2: 6320 Store staff salaries is a heading; post to one of its accounts.");
  await expect(alert.getByRole("listitem")).toHaveCount(1);
  await expect(page).toHaveURL(/\/money\/journals\/manual\/?$/);
  const journals = await page.evaluate(() => window.localStorage.getItem("enzi:v1:money-journals"));
  expect(journals === null || !journals.includes("6320")).toBe(true);
});

test("the store P&L CSV is named for its period and writes a negative amount as a plain number", async ({ page }) => {
  test.setTimeout(150_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await postStoreRent(page);

  await page.goto("/money/reports?report=store-pnl");
  const card = main.locator('[aria-label="Store profit and loss"]');
  const table = card.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Mumbai Bandra store" })).toBeVisible();
  expect(await cell(table, "Result", "Mumbai Bandra store")).toBe(-50000);

  const [fytd] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Download CSV" }).click()]);
  expect(fytd.suggestedFilename()).toMatch(/^IN-store-pnl-Fiscal-year-\d{4}-to-date\.csv$/);
  const lines = readFileSync((await fytd.path())!, "utf8").split(/\r\n/);
  const head = lines[0]!.split(",");
  expect(head[0]).toBe("Line");
  expect(head.at(-1)).toBe("Company total");
  const bandra = head.indexOf("Mumbai Bandra store");
  expect(bandra).toBeGreaterThan(0);
  const result = lines.find((l) => l.startsWith("Result,"))!.split(",");
  // Plain number: no currency sign, no thousands separator, no quotes, no leading apostrophe.
  expect(result[bandra]).toBe("-50000");
  expect(result.at(-1)).toBe("-50000");
  expect(lines.find((l) => l.startsWith("Expenses,"))!.split(",")[bandra]).toBe("50000");

  // A month's file carries that month.
  const month = localDate().slice(0, 7);
  await pick(page, card.getByRole("combobox", { name: "Period" }), month);
  await expect(card).toContainText(`${month} · Posted up to`);
  const [monthly] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Download CSV" }).click()]);
  expect(monthly.suggestedFilename()).toBe(`IN-store-pnl-${month}.csv`);
});

test("switching the store P&L period to a month changes the Company total", async ({ page }) => {
  test.setTimeout(150_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await postStoreRent(page);

  await page.goto("/money/reports?report=store-pnl");
  const card = main.locator('[aria-label="Store profit and loss"]');
  const table = card.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Company total" })).toBeVisible();
  await expect(card).toContainText(/Fiscal year \d{4} to date · Posted up to/);
  expect(await cell(table, "Expenses", "Company total")).toBe(50000);

  // Another month: the journal is outside it, so the Company total falls to zero.
  const period = card.getByRole("combobox", { name: "Period" });
  const current = localDate().slice(0, 7);
  await expect(async () => {
    if (!(await page.getByRole("listbox").isVisible())) await period.click();
    await expect(page.getByRole("option").first()).toBeVisible({ timeout: 1_000 });
  }).toPass();
  const other = (await page.getByRole("option").allTextContents()).map((t) => t.trim()).find((t) => /^\d{4}-\d{2}$/.test(t) && t !== current);
  expect(other).toBeDefined();
  await page.getByRole("option", { name: other!, exact: true }).click();
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(card).toContainText(`${other} · Posted up to`);
  await expect.poll(() => cell(table, "Expenses", "Company total")).toBe(0);
  expect(await cell(table, "Expenses", "Mumbai Bandra store")).toBe(0);

  // The current month holds the journal again; back to fiscal year to date as well.
  await pick(page, period, current);
  await expect.poll(() => cell(table, "Expenses", "Company total")).toBe(50000);
  await pick(page, period, "Fiscal year to date");
  await expect(card).toContainText(/Fiscal year \d{4} to date · Posted up to/);
  await expect.poll(() => cell(table, "Expenses", "Company total")).toBe(50000);
});

test("the Add account dialog opens, fills and saves by keyboard; Escape closes it without saving", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await openChart(page);
  const add = main.getByRole("button", { name: "Add account" });
  const dialog = page.getByRole("dialog", { name: "Add account" });
  const openByKeyboard = async () =>
    expect(async () => {
      if (!(await dialog.isVisible())) {
        await add.focus();
        await page.keyboard.press("Enter");
      }
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();

  await openByKeyboard();
  const code = dialog.getByLabel("Code", { exact: true });
  await expect(code).toBeFocused();
  await page.keyboard.type("6340");
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
  await page.keyboard.type("Store security");
  // Type and Sub-type keep their defaults (Expense, Operating expense); Tab on to the Heading select.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const heading = dialog.getByRole("combobox", { name: "Heading" });
  await expect(heading).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "No heading" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "6300 Store running costs" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(heading).toHaveText("6300 Store running costs");
  await expect(heading).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Add account" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await searchChart(page, "6340");
  await expect(chartRow(page, "6340")).toContainText("Store security");
  await expect(chartRow(page, "6340")).toContainText("6300 Store running costs");

  // Escape: typed values are dropped and the next open starts empty. (Focus lands on <body>, not on Add account: reported, not asserted.)
  await openByKeyboard();
  await page.keyboard.type("6350");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Store cleaning");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await fillStable(main.getByRole("searchbox", { name: "Search the table" }), "6350");
  await expect(chartRow(page, "6350")).toHaveCount(0);
  await openByKeyboard();
  await expect(dialog.getByLabel("Code", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  const saved = await page.evaluate((key) => window.localStorage.getItem(key), STORE);
  expect(saved).not.toContain('"6350"');
});

test("no console errors on the chart of accounts and on the store P&L", async ({ page }) => {
  test.setTimeout(150_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await postStoreRent(page);

  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

  await page.goto("/money/books/chart");
  await expect(main.getByRole("table", { name: "Chart of accounts" })).toBeVisible();
  await searchChart(page, "6310");
  await expect(main.getByRole("button", { name: "Retire 6310 Store rent" })).toBeEnabled();

  await page.goto("/money/reports?report=store-pnl");
  const card = main.locator('[aria-label="Store profit and loss"]');
  await expect(card.getByRole("columnheader", { name: "Company total" })).toBeVisible();
  await pick(page, card.getByRole("combobox", { name: "Period" }), localDate().slice(0, 7));
  await expect(card).toContainText(`${localDate().slice(0, 7)} · Posted up to`);

  expect(errors).toEqual([]);
});

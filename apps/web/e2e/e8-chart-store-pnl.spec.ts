import { type Page } from "@playwright/test";
import { expect, pick, signInAs, switchTo, test } from "./flow";
import { amountOf, fillStable } from "./money";

// E8.9: the editable chart of accounts and the store P&L, end to end as a finance user (ADR-068).

/** Narrows the chart table to one search term and waits for the first matching row. */
async function searchChart(page: Page, term: string) {
  const main = page.getByRole("main");
  await fillStable(main.getByRole("searchbox", { name: "Search the table" }), term);
  await expect(main.getByRole("row").filter({ hasText: term }).first()).toBeVisible();
}

/** The amount in one row of a report table, in the column whose header reads `column` (or the n-th data column). */
async function cell(table: ReturnType<Page["locator"]>, row: string, column: string | number) {
  const headers = (await table.getByRole("columnheader").allTextContents()).map((h) => h.trim());
  const at = typeof column === "number" ? column + 1 : headers.findIndex((h) => h.startsWith(column));
  expect(at).toBeGreaterThan(0);
  const text = await table.getByRole("row").filter({ has: table.page().getByRole("rowheader", { name: row, exact: true }) }).getByRole("cell").nth(at - 1).textContent();
  return amountOf(text!);
}

test("E8: add 6340 under 6300 → journal Dr 6310 / Cr 1100 for Bandra → trial balance subtotal → store P&L → retire refused → store user denied, auditor sees the chart read-only", async ({ page }) => {
  test.setTimeout(240_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");

  // 1. Add 6340 Store security under the 6300 heading.
  await page.goto("/money/books/chart");
  await expect(main.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  const add = main.getByRole("button", { name: "Add account" });
  await expect(add).toBeEnabled();
  const dialog = page.getByRole("dialog", { name: "Add account" });
  await expect(async () => {
    if (!(await dialog.isVisible())) await add.click();
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await fillStable(dialog.getByLabel("Code", { exact: true }), "6340");
  await fillStable(dialog.getByLabel("Name", { exact: true }), "Store security");
  await pick(page, dialog.getByRole("combobox", { name: "Heading" }), "6300 Store running costs");
  await dialog.getByRole("button", { name: "Add account" }).click();
  await expect(dialog).toBeHidden();
  await searchChart(page, "6340");
  const added = main.getByRole("row").filter({ hasText: "6340" });
  await expect(added).toContainText("Store security");
  await expect(added).toContainText("6300 Store running costs");
  await expect(added).toContainText("Active");

  // 2. Manual journal in the India book: Dr 6310 Store rent 50,000 at Mumbai Bandra, Cr 1100 Bank.
  await page.goto("/money/journals/manual");
  await expect(main.getByRole("heading", { level: 1, name: "New manual journal" })).toBeVisible();
  await pick(page, main.getByRole("combobox", { name: "Company" }), "ENZI India");
  await fillStable(main.getByLabel("Memo", { exact: true }), "E2E store rent");
  await pick(page, "Account 1", "6310 Store rent");
  await pick(page, "Store 1", "Mumbai Bandra");
  await fillStable(main.getByLabel("Amount (INR)").first(), "50000");
  await pick(page, "Account 2", "1100 Bank");
  await pick(page, main.locator("#mj-side-1"), "Credit");
  await fillStable(main.getByLabel("Amount (INR)").nth(1), "50000");
  await expect(main.getByTestId("mj-totals")).toHaveText("Debit 50000.00 · Credit 50000.00 · Balanced");
  await main.getByRole("button", { name: "Post journal" }).click();
  await expect(page).toHaveURL(/\/money\/journals\/view\/?\?id=JE-IN-/);
  const lines = main.getByRole("table", { name: "Journal lines" });
  await expect(lines.getByRole("row").filter({ hasText: "6310 Store rent" })).toContainText("50000.00");
  await expect(lines.getByRole("row").filter({ hasText: "6310 Store rent" })).toContainText("Mumbai Bandra");
  await expect(lines.getByRole("row").filter({ hasText: "1100 Bank" })).toContainText("50000.00");

  // 3. The trial balance shows the 6300 subtotal with the 50,000.
  await page.goto("/money/journals/trial-balance");
  await expect(main.getByRole("heading", { level: 1, name: "Trial balance" })).toBeVisible();
  await pick(page, main.getByRole("combobox", { name: "Company" }), "ENZI India");
  const heading = main.getByRole("row").filter({ hasText: "6300 Store running costs" });
  await expect(heading).toBeVisible();
  await expect(heading.getByRole("cell").nth(2)).toHaveText("50000.00");
  await expect(heading.getByRole("cell").nth(4)).toHaveText("50000.00");
  await expect(main.getByRole("row").filter({ hasText: "6310 Store rent" }).getByRole("cell").nth(2)).toHaveText("50000.00");
  await expect(main.getByTestId("tb-totals")).toHaveText(/· Balanced$/);

  // 4. Store P&L: Bandra Expenses 50,000; the Company total equals the P&L report's fiscal-year-to-date Expenses.
  await page.goto("/money/reports?report=store-pnl");
  const store = main.locator('[aria-label="Store profit and loss"]');
  const storeTable = store.getByRole("table");
  await expect(storeTable.getByRole("columnheader", { name: "Mumbai Bandra store" })).toBeVisible();
  expect(await cell(storeTable, "Expenses", "Mumbai Bandra store")).toBe(50000);
  const companyTotal = await cell(storeTable, "Expenses", "Company total");
  expect(companyTotal).toBe(50000);
  await page.goto("/money/reports?report=pnl");
  const pnl = main.locator('[aria-label="Profit and loss IN"]');
  await expect(pnl.getByRole("heading", { name: /^ENZI India/ })).toBeVisible();
  expect(await cell(pnl.getByRole("table"), "Expenses", "Fiscal year to date")).toBe(companyTotal);

  // 5. Retiring 6310 is refused for its balance; retiring 1100 for being a system account.
  await page.goto("/money/books/chart");
  await searchChart(page, "6310");
  await main.getByRole("button", { name: "Retire 6310 Store rent" }).click();
  await page.getByRole("alertdialog", { name: "Retire 6310 Store rent?" }).getByRole("button", { name: "Retire", exact: true }).click();
  await expect(main.getByRole("alert")).toHaveText("6310 Store rent still has a balance of ₹50,000.00 in ENZI India. Move it first.");
  await expect(main.getByRole("row").filter({ hasText: "6310" })).toContainText("Active");

  await searchChart(page, "1100");
  await main.getByRole("button", { name: "Retire 1100 Bank" }).click();
  await page.getByRole("alertdialog", { name: "Retire 1100 Bank?" }).getByRole("button", { name: "Retire", exact: true }).click();
  await expect(main.getByRole("alert")).toHaveText("1100 Bank is a system account and cannot be retired.");

  // 6. A store user cannot open the chart at all (Money is closed to the store role); the auditor, who may look, sees it read-only.
  await switchTo(page, "Priya Nair");
  await page.goto("/money/books/chart");
  await expect(main.getByText("You don't have access to Money.")).toBeVisible();
  await expect(main.getByRole("table", { name: "Chart of accounts" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^(Add account|Edit|Retire|Bring back)/ })).toHaveCount(0);

  await switchTo(page, "Anil Mehta");
  await page.goto("/money/books/chart");
  await expect(main.getByRole("heading", { level: 1, name: "Chart of accounts" })).toBeVisible();
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await searchChart(page, "6310");
  await expect(main.getByRole("button", { name: "Add account" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: /^(Edit|Retire|Bring back) / })).toHaveCount(0);
  await expect(main.getByRole("columnheader", { name: "Actions" })).toHaveCount(0);
});

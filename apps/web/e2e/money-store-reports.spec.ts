import { readFileSync } from "node:fs";

import { type Locator, type Page } from "@playwright/test";
import { expect, pick, signInAs, switchTo, test } from "./flow";
import { amountOf, fillStable, postNewEvents } from "./money";

// Plan S6.24 (Money e2e), flows 7–9: a till close → posted → banked as a deposit; a demo settlement import with an unmatched
// row; a credit note's store credit lands in the ledger as it does on the customer (Reports → Liabilities and export);
// the monthly P&L pack "Run now" writes outbox rows.

const rupees = (text: string) => Number(text.replace(/[^\d.-]/g, ""));
const expectedCell = (dialog: Locator, method: string) =>
  dialog.getByRole("row").filter({ has: dialog.page().getByRole("cell", { name: method, exact: true }) }).getByRole("cell").nth(1);

/** Bandra's seeded open session (ses-seed-14): one cash sale, then closed at exactly what is expected. */
async function closeBandraTill(page: Page) {
  const main = page.getByRole("main");
  await page.goto("/selling/till");
  await expect(main.getByRole("heading", { level: 1, name: "Till" })).toBeVisible();
  // One walk-in cash sale, so the close has cash above the float to bank.
  await expect(async () => {
    await main.getByLabel("SKU code").fill("sku-pace-tee-ember-l");
    await main.getByRole("button", { name: "Add item" }).click();
    await expect(main.getByText("Pace Tee · Ember · L × 1")).toBeVisible({ timeout: 1_000 });
  }).toPass();
  const total = rupees((await main.getByText(/^Total ₹/).textContent())!);
  await main.getByRole("button", { name: "Take payment" }).click();
  const tender = page.getByRole("dialog", { name: "Take payment" });
  await tender.getByLabel("Cash received (₹)").fill(String(total));
  await expect(tender.getByRole("status")).toHaveText("Paid in full");
  await tender.getByRole("button", { name: "Complete sale" }).click();
  await expect(page).toHaveURL(/\/selling\/sales\/view\/?\?id=/);
  await page.goto("/selling/till");
  await main.getByRole("button", { name: "Close the till" }).click();
  const dialog = page.getByRole("dialog", { name: "Close the till" });
  for (const m of ["Cash", "Card", "Store credit", "Points"]) {
    const expected = rupees((await expectedCell(dialog, m).textContent())!);
    await dialog.getByLabel(`Counted ${m.toLowerCase()}`).fill(String(expected));
  }
  await dialog.getByRole("button", { name: "Close and send to head office" }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByText("No till session is open at this store.", { exact: false })).toBeVisible();
}

/** The India book's store credit check on Reports → Liabilities and export. */
async function storeCredit(page: Page) {
  const main = page.getByRole("main");
  await page.goto("/money/reports?report=liabilities");
  const card = main.locator('[aria-label="Liabilities IN"]');
  await expect(card).toContainText("Store credit (2400)");
  const text = (await card.textContent())!;
  const m = /Store credit \(2400\)Ledger (-?[\d,.]+) · Customers (-?[\d,.]+) · Difference (-?[\d,.]+)/.exec(text)!;
  const unexplained = /Unexplained: (-?[\d,.]+)/.exec(text)?.[1];
  return { ledger: amountOf(m[1]!), customers: amountOf(m[2]!), difference: amountOf(m[3]!), unexplained: unexplained === undefined ? undefined : amountOf(unexplained) };
}

test("7a. till close → posted → finance banks it as a deposit; the deposited session cannot be picked again", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");
  await signInAs(page, "Priya Nair");
  await closeBandraTill(page);

  await switchTo(page, "Farah Khan");
  await page.goto("/money/store-money");
  const table = main.getByRole("table", { name: "Closed till sessions by store and day" });
  const row = table.getByRole("row").filter({ hasText: "ses-seed-14" });
  // Not posted yet: it cannot be deposited.
  await expect(row).toContainText("Not posted");
  await expect(row.getByRole("checkbox", { name: "Select ses-seed-14" })).toBeDisabled();
  // The seeded till close below its float stays unposted too.
  await expect(table.getByRole("row").filter({ hasText: "ses-seed-13" }).getByRole("checkbox")).toBeDisabled();

  await postNewEvents(page);
  await page.goto("/money/store-money");
  await expect(row).toContainText("In transit");
  const transit = main.getByText(/^Cash in transit: /);
  const bandraBefore = amountOf(/Mumbai Bandra store ([\d,.]+)/.exec((await transit.textContent())!)![1]!);
  // Counted cash less the ₹2,000 float is what goes to the bank.
  const cash = amountOf((await row.getByRole("cell").nth(5).textContent())!) - 2000;
  expect(cash).toBeGreaterThan(0);
  const record = main.getByRole("button", { name: "Record bank deposit" });
  await expect(record).toBeDisabled();
  await row.getByRole("checkbox", { name: "Select ses-seed-14" }).check();
  await expect(record).toBeEnabled();
  await record.click();
  await expect(row).toContainText(/Deposited \S+/);
  await expect(row.getByRole("checkbox", { name: "Select ses-seed-14" })).toBeDisabled();
  await expect(record).toBeDisabled();
  const bandraAfter = amountOf(/Mumbai Bandra store ([\d,.]+)/.exec((await transit.textContent())!)![1]!);
  expect(bandraAfter).toBeCloseTo(bandraBefore - cash, 2);

  // The deposit is a journal in the India book.
  await page.goto("/money/journals");
  await main.getByLabel("Search the table").fill("ses-seed-14");
  await expect(main.getByRole("table", { name: "Posted journals, newest first" }).getByRole("link", { name: /^JE-IN-2627-/ })).not.toHaveCount(0);
});

test("7b. a demo settlement import with an unmatched row keeps it as an exception for finance", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await page.goto("/money/store-money");
  const file = main.getByLabel("Settlement file (CSV)");
  const importButton = main.getByRole("button", { name: "Import settlement" });
  await expect(importButton).toBeDisabled();

  // A broken file is refused in the preview.
  await fillStable(file, "not,a,settlement");
  await expect(main.getByRole("alert").first()).toBeVisible();
  await expect(importButton).toBeDisabled();

  await expect(async () => {
    await main.getByRole("button", { name: "Load demo settlement file" }).click();
    await expect(file).toHaveValue(/^ref,gross,fee,feeGst,net,payoutOn\n/, { timeout: 1_000 });
  }).toPass();
  const demo = await file.inputValue();
  const [, first] = demo.split("\n");
  expect(first).toMatch(/^DEMO-PAY-\d+,/);
  // Already-settled refs are not offered again.
  expect(demo).not.toContain("DEMO-PAY-100230");
  // Add a row no order or till session has.
  const stray = first!.replace(/^[^,]+/, "DEMO-PAY-E2E-404");
  await fillStable(file, `${demo}\n${stray}`);
  await expect(main.getByText(/^\d+ matched, 1 unmatched\.$/)).toBeVisible();
  await importButton.click();

  const rows = main.getByRole("table", { name: "Rows of STL-000002" });
  await expect(rows).toBeVisible();
  // More rows than one page: sort by ref until the stray one (sorts after the digits) is on the first page.
  const strayRow = rows.getByRole("row").filter({ hasText: "DEMO-PAY-E2E-404" });
  await expect(async () => {
    if ((await strayRow.count()) === 0) await rows.getByRole("button", { name: "Ref", exact: true }).click();
    await expect(strayRow).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  await expect(strayRow).toContainText("Unmatched: No order or till session has this ref.");
  await expect(rows.getByRole("row").filter({ hasText: /Posted$/ }).first()).toBeVisible();
  await expect(main.getByText(/^Exceptions for finance: /)).toContainText("DEMO-PAY-E2E-404 (STL-000002)");
  await expect(file).toHaveValue("");
});

test("7c. an unmatched settlement row is a finance item on Needs attention that opens Store money; it belongs to finance", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  const item = (ref: string) => main.getByRole("link").filter({ hasText: new RegExp(`Settlement STL-\\d+ row ${ref} did not match`) });
  await signInAs(page, "Farah Khan");
  await page.goto("/needs-attention");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  // The seeded STL-000001 row DEMO-PAY-999001 is finance's.
  await expect(item("DEMO-PAY-999001")).toHaveCount(1);
  await expect(item("DEMO-PAY-999001")).toContainText("Settlement to match");
  await expect(item("DEMO-PAY-999001")).toContainText("Farah Khan");
  // The kind filter narrows to settlements.
  await pick(page, "What", "Settlements to match");
  await expect(item("DEMO-PAY-999001")).toHaveCount(1);
  await expect(main.getByRole("link").filter({ hasText: "Approve payment run" })).toHaveCount(0);
  await item("DEMO-PAY-999001").click();
  await expect(page).toHaveURL(/\/money\/store-money\/?$/);
  await expect(main.getByRole("heading", { level: 1, name: "Store money" })).toBeVisible();

  // A newly imported unmatched row adds one more item.
  const file = main.getByLabel("Settlement file (CSV)");
  await expect(async () => {
    await main.getByRole("button", { name: "Load demo settlement file" }).click();
    await expect(file).toHaveValue(/^ref,gross,fee,feeGst,net,payoutOn\n/, { timeout: 1_000 });
  }).toPass();
  const demo = await file.inputValue();
  await fillStable(file, `${demo}\n${demo.split("\n")[1]!.replace(/^[^,]+/, "DEMO-PAY-E2E-405")}`);
  await main.getByRole("button", { name: "Import settlement" }).click();
  await expect(main.getByText(/^Exceptions for finance: /)).toContainText("DEMO-PAY-E2E-405 (STL-000002)");
  await page.goto("/needs-attention");
  await expect(item("DEMO-PAY-E2E-405")).toHaveCount(1);
  await expect(item("DEMO-PAY-999001")).toHaveCount(1);

  // It is finance's: the Who filter shows it for Farah Khan, not for the store manager.
  await pick(page, "Who", "Farah Khan");
  await expect(item("DEMO-PAY-999001")).toHaveCount(1);
  await pick(page, "Who", "Priya Nair");
  await expect(item("DEMO-PAY-999001")).toHaveCount(0);
});

test("8. a credit note's store credit moves the 2400 ledger by what the customer got; the gap is only pre-go-live history; exports download", async ({ page }) => {
  test.setTimeout(240_000);
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await postNewEvents(page);
  const before = await storeCredit(page);
  expect(before.unexplained).toBe(0);

  // Support refunds inspected return RET-000002 as store credit: a credit note is issued.
  await switchTo(page, "Neha Kulkarni");
  await page.goto("/selling/customer-returns/view?id=ret-seed-02");
  await main.getByRole("button", { name: "Refund as store credit" }).click();
  await expect(main.getByText("Refunded", { exact: true }).first()).toBeVisible();
  const detail = (label: string) => main.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");
  const refunded = rupees((await detail("Store credit").textContent())!);
  expect(refunded).toBeGreaterThan(0);
  const noteNo = (await detail("Credit note").getByRole("link").textContent())!.trim();

  await switchTo(page, "Farah Khan");
  const posted = await postNewEvents(page);
  expect(posted).toBeGreaterThan(0);
  const after = await storeCredit(page);
  expect(after.customers - before.customers).toBeCloseTo(refunded, 2);
  expect(after.ledger - before.ledger).toBeCloseTo(refunded, 2);
  expect(after.difference).toBeCloseTo(before.difference, 2);
  expect(after.unexplained).toBe(0);

  // The credit note has its journal.
  await page.goto("/money/journals");
  await main.getByLabel("Search the table").fill(noteNo);
  await expect(main.getByRole("table", { name: "Posted journals, newest first" }).getByRole("link", { name: /^JE-IN-2627-/ })).not.toHaveCount(0);

  // Export tab: the India journal lines and monthly summary for FY 2627.
  await page.goto("/money/reports?report=liabilities");
  const card = main.locator('[aria-label="Liabilities IN"]');
  const [lines] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Journal lines CSV 2627" }).click()]);
  expect(lines.suggestedFilename()).toBe("IN-2627-journal-lines.csv");
  const text = readFileSync((await lines.path())!, "utf8");
  expect(text).toContain("2400");
  // The credit note credits the store credit liability.
  expect(text).toMatch(/,2400,0,[\d.]+,,,credit-note:/);
  const [summary] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Monthly summary CSV 2627" }).click()]);
  expect(summary.suggestedFilename()).toBe("IN-2627-monthly-summary.csv");
});

test("9. Monthly P&L pack: finance's Run now writes outbox rows, once a day", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Farah Khan");
  await page.goto("/reports");
  await expect(main.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  const pack = main.locator('[aria-label="Monthly P&L pack"]');
  await expect(pack).toContainText("Not run yet");
  await expect(pack).toContainText("To: ");
  await expect(pack).toContainText("Farah Khan");
  await pack.getByRole("button", { name: "Run now (demo)" }).click();
  await expect(pack.getByRole("status")).toHaveText(/^Wrote \d+ rows? to the outbox\.$/);
  await expect(pack).toContainText(/Last run \d+ \w{3} \d{2}:\d{2}/);
  await pack.getByRole("button", { name: "Run now (demo)" }).click();
  await expect(pack.getByRole("status")).toHaveText("Already run today. Nothing new was written.");
  // Finance runs only the P&L pack.
  await expect(main.locator('[aria-label="Daily sales"]').getByRole("button", { name: "Run now (demo)" })).toHaveCount(0);
});

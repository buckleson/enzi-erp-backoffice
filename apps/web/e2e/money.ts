import { type Locator, type Page } from "@playwright/test";
import { expect } from "./flow";

// Shared steps for the Money (finance) specs, plan S6.24.

/** Fills an input until the value sticks: typing before hydration is wiped when React takes over. */
export async function fillStable(input: Locator, value: string) {
  await expect(async () => {
    await input.fill(value);
    await expect(input).toHaveValue(value, { timeout: 500 });
  }).toPass();
}

/**
 * Money overview → "Post new events". The button is enabled only once the app has hydrated and loaded what is pending,
 * so one click lands. Returns how many journals the run posted.
 */
export async function postNewEvents(page: Page): Promise<number> {
  const main = page.getByRole("main");
  await page.goto("/money");
  await expect(main.getByRole("heading", { level: 1, name: "Money overview" })).toBeVisible();
  const button = main.getByRole("button", { name: "Post new events" });
  await expect(button).toBeEnabled();
  await button.click();
  const status = main.getByRole("status").filter({ hasText: /^Posted \d+ new journals?/ });
  await expect(status).toBeVisible({ timeout: 90_000 });
  // Both books have nothing left waiting.
  for (const book of ["ENZI Singapore", "ENZI India"]) {
    await expect(main.getByRole("region", { name: `${book} book` })).toContainText(/Waiting to post\s*0\s*Last posted/);
  }
  return Number(/^Posted (\d+)/.exec((await status.textContent())!)![1]);
}

/** The trial balance totals line for a book, for the fiscal year to date. */
export async function trialBalanceTotals(page: Page, company: "ENZI Singapore" | "ENZI India") {
  const main = page.getByRole("main");
  if (!/\/money\/journals\/trial-balance\/?$/.test(new URL(page.url()).pathname)) await page.goto("/money/journals/trial-balance");
  await expect(main.getByRole("heading", { level: 1, name: "Trial balance" })).toBeVisible();
  const trigger = main.getByRole("combobox", { name: "Company" });
  if (((await trigger.textContent()) ?? "").trim() !== company) {
    await expect(async () => {
      await trigger.click();
      await page.getByRole("option", { name: company }).click({ timeout: 1_000 });
    }).toPass();
  }
  await expect(trigger).toHaveText(company);
  const totals = main.getByTestId("tb-totals");
  await expect(totals).toBeVisible();
  const text = (await totals.textContent())!;
  const [, dr, cr] = /Total debit ([\d,.-]+) · Total credit ([\d,.-]+)/.exec(text)!;
  return { text, debit: Number(dr!.replace(/,/g, "")), credit: Number(cr!.replace(/,/g, "")) };
}

/** Number shown in a money string such as "SGD 3,578" or "3998.50". */
export const amountOf = (text: string) => Number(text.replace(/[^\d.-]/g, ""));

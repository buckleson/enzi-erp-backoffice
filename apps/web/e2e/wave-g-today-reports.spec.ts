import { expect, signInAs, switchTo, test } from "./flow";

// Plan S-G.21 (wave G): the five morning numbers on Today (founder and auditor, not a store user) and the scheduled reports
// page, where the founder's "Run now (demo)" writes outbox rows once a day and the auditor only looks.

const NUMBERS = ["Yesterday's sales", "Stock-outs now", "Orders not shipped", "Late POs", "Returns rate, 30 days"];

test("Today: the founder and the auditor see the five morning numbers, each linking to its report; the store manager sees none", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");
  const strip = main.getByRole("region", { name: "Morning numbers" });
  await expect(strip).toBeVisible();
  for (const label of NUMBERS) await expect(strip).toContainText(label);
  await expect(strip.getByRole("link")).toHaveCount(5);
  await expect(strip).toContainText(/Store ₹[\d,]+ · Online ₹[\d,]+/);

  // The late-POs number opens the buying side.
  await strip.getByRole("link").filter({ hasText: "Late POs" }).click();
  await expect(page).not.toHaveURL(/\/today\/?$/);
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();

  // The auditor sees them too.
  await switchTo(page, "Anil Mehta");
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Anil$/);
  await expect(strip.getByRole("link")).toHaveCount(5);

  await switchTo(page, "Priya Nair");
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Priya$/);
  await expect(main.getByLabel("Needs you now").or(main.getByText("Nothing needs you right now."))).toBeVisible();
  await expect(main.getByRole("region", { name: "Morning numbers" })).toHaveCount(0);
  for (const label of NUMBERS) await expect(main.getByText(label, { exact: true })).toHaveCount(0);
});

test("Scheduled reports: the founder has Run now on every schedule and runs Daily sales (outbox rows, once a day); the auditor sees no Run now", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");
  await page.goto("/reports");
  await expect(main.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  const daily = main.locator('[aria-label="Daily sales"]');
  await expect(daily).toContainText("08:00 every day");
  await expect(daily).toContainText("To: Sujith");
  await expect(daily).toContainText("Not run yet");
  // The founder can run every schedule now, the monthly P&L pack included (scheduled-reports.tsx RUNNERS).
  for (const name of ["Daily sales", "Weekly stock health", "Weekly supplier performance", "Monthly P&L pack"])
    await expect(main.locator(`[aria-label="${name}"]`).getByRole("button", { name: "Run now (demo)" })).toHaveCount(1);

  await daily.getByRole("button", { name: "Run now (demo)" }).click();
  await expect(daily).toContainText(/Wrote \d+ rows? to the outbox\./);
  await expect(daily).toContainText(/Last run \d+ \w{3} \d{2}:\d{2}/);
  // A second run the same day writes nothing new.
  await daily.getByRole("button", { name: "Run now (demo)" }).click();
  await expect(daily).toContainText("Already run today. Nothing new was written.");

  // The auditor sees the schedules and the last run, but no Run now anywhere.
  await switchTo(page, "Anil Mehta");
  await page.goto("/reports");
  await expect(daily).toContainText(/Last run \d+ \w{3} \d{2}:\d{2}/);
  await expect(main.getByRole("button", { name: "Run now (demo)" })).toHaveCount(0);
});

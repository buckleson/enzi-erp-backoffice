import { type Locator, type Page } from "@playwright/test";
import { expect, pick } from "./flow";

// Shared steps for the Phase 5 Making specs (making-*.spec.ts).

/** A 1×1 PNG: photo and evidence for inspections. */
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

export const makingUrl = (kind: "tech-packs" | "production-orders" | "inspections", id: string) => `/making/${kind}/view?id=${encodeURIComponent(id)}`;

/** Pace Tee v1 spec at size M (CH, LEN, SLV, SH, NK), the version pinned on PRD-000001. */
export const PACE_TEE_M = { CH: "52", LEN: "70", SLV: "21", SH: "44", NK: "18" } as const;

/** Clicks a Radix tab (SegmentedControl) until it is the selected one: a click before hydration does nothing. */
export async function openTab(tabs: Locator, name: string) {
  const tab = tabs.getByRole("tab", { name, exact: true });
  await expect(async () => {
    if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 1_000 });
  }).toPass();
}

/** A table row that has a cell with exactly this text. */
export const rowWith = (page: Page, table: Locator, cell: string) => table.getByRole("row").filter({ has: page.getByRole("cell", { name: cell, exact: true }) });

/** QC plans a final inspection on a production order from its defaults (factory, lot = the order's pieces); returns its number. */
export async function planFinal(page: Page, prdId: string) {
  const main = page.getByRole("main");
  await page.goto(`/making/inspections/new?prd=${prdId}`);
  await expect(main.getByRole("heading", { level: 1, name: "Plan an inspection" })).toBeVisible();
  await expect(main.getByRole("combobox", { name: "Kind" })).toHaveText("Final");
  await main.getByRole("button", { name: "Plan inspection" }).click();
  await expect(page).toHaveURL(/\/making\/inspections\/view\/?\?id=[^&]+$/);
  const heading = main.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/^Final inspection INS-\d{6}$/);
  return (await heading.textContent())!.replace("Final inspection ", "").trim();
}

/** Fills one measured value per point of measure (size M) and attaches one evidence file on the record form. */
export async function measureAndAttach(page: Page, values: Record<string, string>) {
  const main = page.getByRole("main");
  for (const [code, v] of Object.entries(values)) await main.getByRole("textbox", { name: `${code} M`, exact: true }).fill(v);
  await main.getByLabel("Add a file").setInputFiles({ name: "lot-photo.png", mimeType: "image/png", buffer: PNG });
  await expect(main.getByText("lot-photo.png", { exact: true })).toBeVisible();
}

/** On an inspection's page: opens the record form, records a clean pass on Pace Tee v1 at size M, and lands back on the page. */
export async function recordPass(page: Page) {
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Record result" }).click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/^Record INS-\d{6}$/);
  await measureAndAttach(page, PACE_TEE_M);
  await expect(main.getByText("Nothing. The result can be recorded.")).toBeVisible();
  await main.getByRole("button", { name: "Record result" }).click();
  await expect(page).toHaveURL(/\/making\/inspections\/view\/?\?id=[^&]+$/);
  await expect(main.getByText("Passed.", { exact: true })).toBeVisible();
}

/** Opens a Radix select inside a container (for dialogs). */
export const pickIn = (page: Page, scope: Locator, combobox: string, option: string | RegExp) => pick(page, scope.getByRole("combobox", { name: combobox }), option);

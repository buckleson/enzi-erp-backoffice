import type { Page } from "@playwright/test";
import { expect, pick, reload, signInAs, test } from "./flow";

// E1.9 edge cases a real browser shows: setup and styles survive a reload, the list's Department and Collar filters narrow
// to the new style, editing a style's department refills HSN but keeps its sizes, and setup loads from a direct URL.
// Each test starts from the seed (fresh storage on the tab's first load). Data is invented.

const MEN_POLOS = "Apparel · Men · Men polos";

/** Adds department "Men polos" (HSN 6105, S-XL, needs Fabric and Fit) and the required pick field Collar for it. */
async function addDepartmentAndCollar(page: Page) {
  const main = page.getByRole("main");
  const dialog = page.getByRole("dialog");
  await page.goto("/stock/styles/setup");
  await expect(main.getByRole("heading", { level: 1, name: "Product setup" })).toBeVisible();
  await main.getByRole("listitem", { name: "Section Men", exact: true }).getByRole("button", { name: "Add department" }).click();
  await dialog.getByLabel("Name").fill("Men polos");
  await dialog.getByLabel("HSN code").fill("6105");
  for (const size of ["S", "M", "L", "XL"]) await dialog.getByRole("button", { name: size, exact: true }).click();
  await dialog.getByRole("group", { name: "Required: Fabric" }).getByRole("button", { name: "Fabric", exact: true }).click();
  await dialog.getByRole("group", { name: /^Required: / }).getByRole("button", { name: "Fit", exact: true }).click();
  await dialog.getByRole("button", { name: "Add department" }).click();
  await expect(main.getByRole("listitem", { name: "Department Men polos", exact: true })).toBeVisible();

  await main.getByRole("button", { name: "Add field" }).click();
  await dialog.getByLabel("Label").fill("Collar");
  await pick(page, "Type", "Pick list");
  await dialog.getByLabel("Options").fill("Polo\nMandarin\nButton-down");
  await pick(page, "Level", MEN_POLOS);
  await pick(page, "Required", "Yes");
  await dialog.getByRole("button", { name: "Add field" }).click();
  await expect(main.getByRole("listitem", { name: "Field Collar" })).toBeVisible();
}

/** Saves style "Court Polo" under Men polos with every required value; lands on the styles list. */
async function addCourtPolo(page: Page) {
  const main = page.getByRole("main");
  await page.goto("/stock/styles/new");
  await pick(page, "Department", MEN_POLOS);
  await expect(main.getByLabel("HSN code")).toHaveValue("6105");
  await main.getByLabel("Style name").fill("Court Polo");
  await main.getByLabel("Code", { exact: true }).fill("court-polo");
  await main.getByLabel("MRP in rupees").fill("1999");
  await main.getByLabel("Cost in rupees").fill("800");
  await main.getByLabel("Colour name").fill("Navy");
  await main.getByLabel("Colour code").fill("nvy");
  await main.getByLabel("Fabric", { exact: true }).fill("Cotton pique");
  await pick(page, "Fit", "Regular");
  await pick(page, "Collar", "Polo");
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/?$/);
}

test("the department, the founder field and the new style survive a page reload", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await addDepartmentAndCollar(page);

  await reload(page);
  await expect(main.getByRole("listitem", { name: "Department Men polos", exact: true })).toBeVisible();
  await expect(main.getByRole("listitem", { name: "Field Collar" })).toBeVisible();

  await addCourtPolo(page);
  await reload(page);
  await expect(main.getByRole("link", { name: "Court Polo" })).toBeVisible();

  // The saved style still carries the department's HSN after a reload of its own page.
  await main.getByRole("link", { name: "Court Polo" }).click();
  await expect(main.getByRole("heading", { level: 1, name: /Court Polo/ })).toBeVisible();
  await reload(page);
  await expect(main.getByText("6105").first()).toBeVisible();
});

test("the Department filter and a Collar field filter narrow the styles list to the new style", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  const rows = main.getByRole("row").filter({ has: page.getByRole("link") });
  await signInAs(page, "Aditi Rao");
  await addDepartmentAndCollar(page);
  await addCourtPolo(page);

  // Seeded styles are listed before any filter.
  expect(await rows.count()).toBeGreaterThan(1);

  // Department alone: only Court Polo.
  await pick(page, "Department", MEN_POLOS);
  await expect(rows).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Court Polo" })).toBeVisible();

  // Collar = Mandarin: nothing matches.
  await pick(page, "Field", "Collar");
  await pick(page, "Value", "Mandarin");
  await expect(main.getByRole("link", { name: "Court Polo" })).toHaveCount(0);

  // Collar = Polo: Court Polo is back.
  await pick(page, "Value", "Polo");
  await expect(rows).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Court Polo" })).toBeVisible();

  // Field filter alone (department back to All): seeded styles have no Collar, so still only Court Polo.
  await pick(page, "Department", /^All/);
  await expect(rows).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Court Polo" })).toBeVisible();
});

test("editing a style into another department refills its HSN but keeps its sizes", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await addDepartmentAndCollar(page);
  await addCourtPolo(page);

  await main.getByRole("link", { name: "Court Polo" }).click();
  await main.getByRole("link", { name: "Edit style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/edit/);
  const editUrl = page.url();
  await expect(main.getByLabel("HSN code")).toHaveValue("6105");

  // Men tops defaults to HSN 6109 and sizes XS-XL: HSN follows, sizes stay S-XL.
  await pick(page, "Department", "Apparel · Men · Men tops");
  await expect(main.getByLabel("HSN code")).toHaveValue("6109");
  for (const size of ["S", "M", "L", "XL"]) await expect(main.getByRole("button", { name: size, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("button", { name: "XS", exact: true })).toHaveAttribute("aria-pressed", "false");

  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/?$/);

  // After a fresh load the saved style keeps the new HSN and the old sizes.
  await page.goto(editUrl);
  await expect(main.getByLabel("HSN code")).toHaveValue("6109");
  for (const size of ["S", "M", "L", "XL"]) await expect(main.getByRole("button", { name: size, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("button", { name: "XS", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("product setup loads from a direct URL and on reload", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  const response = await page.goto("/stock/styles/setup");
  expect(response?.status()).toBe(200);
  await expect(main.getByRole("heading", { level: 1, name: "Product setup" })).toBeVisible();
  await expect(main.getByRole("listitem", { name: "Section Men", exact: true })).toBeVisible();
  await reload(page);
  await expect(main.getByRole("heading", { level: 1, name: "Product setup" })).toBeVisible();
  await expect(main.getByRole("listitem", { name: "Section Men", exact: true })).toBeVisible();
});

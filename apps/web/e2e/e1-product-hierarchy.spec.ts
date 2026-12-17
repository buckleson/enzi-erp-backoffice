import { expect, pick, signInAs, switchTo, test } from "./flow";

// E1.9 (epic E1, product hierarchy): sourcing adds a department and a founder field, files a style under it, filters the list
// by it, is refused when retiring it, and opens the stock report by product level. A store user sees setup read-only.

test("sourcing sets up a department and a field, adds a style under it, and a store user sees setup read-only", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  const dialog = page.getByRole("dialog");

  // 1. Add the department under Apparel > Men.
  await signInAs(page, "Aditi Rao");
  await page.goto("/stock/styles/setup");
  await expect(main.getByRole("heading", { level: 1, name: "Product setup" })).toBeVisible();
  const men = main.getByRole("listitem", { name: "Section Men", exact: true });
  await men.getByRole("button", { name: "Add department" }).click();
  await dialog.getByLabel("Name").fill("Men polos");
  await dialog.getByLabel("HSN code").fill("6105");
  for (const size of ["S", "M", "L", "XL"]) await dialog.getByRole("button", { name: size, exact: true }).click();
  await dialog.getByRole("group", { name: "Required: Fabric" }).getByRole("button", { name: "Fabric", exact: true }).click();
  await dialog.getByRole("group", { name: /^Required: / }).getByRole("button", { name: "Fit", exact: true }).click();
  await dialog.getByRole("button", { name: "Add department" }).click();
  await expect(main.getByRole("listitem", { name: "Department Men polos", exact: true })).toBeVisible();

  // 2. Add the founder field Collar for that department.
  await main.getByRole("button", { name: "Add field" }).click();
  await dialog.getByLabel("Label").fill("Collar");
  await pick(page, "Type", "Pick list");
  await dialog.getByLabel("Options").fill("Polo\nMandarin\nButton-down");
  await pick(page, "Level", "Apparel · Men · Men polos");
  await pick(page, "Required", "Yes");
  await dialog.getByRole("button", { name: "Add field" }).click();
  await expect(main.getByRole("listitem", { name: "Field Collar" })).toBeVisible();

  // 3. A new style under the department starts from its HSN and sizes.
  await page.goto("/stock/styles/new");
  await pick(page, "Department", "Apparel · Men · Men polos");
  await expect(main.getByLabel("HSN code")).toHaveValue("6105");
  for (const size of ["S", "M", "L", "XL"]) await expect(main.getByRole("button", { name: size, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("button", { name: "XXL", exact: true })).toHaveAttribute("aria-pressed", "false");
  await main.getByLabel("Style name").fill("Court Polo");
  await main.getByLabel("Code", { exact: true }).fill("court-polo");
  await main.getByLabel("MRP in rupees").fill("1999");
  await main.getByLabel("Cost in rupees").fill("800");
  await main.getByLabel("Colour name").fill("Navy");
  await main.getByLabel("Colour code").fill("nvy");

  // 4. Saving is refused until Fabric, Fit and Collar are picked.
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/new/);
  await expect(main.getByRole("alert")).not.toHaveCount(0);
  await main.getByLabel("Fabric", { exact: true }).fill("Cotton pique");
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/new/);
  await pick(page, "Fit", "Regular");
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/new/);
  await pick(page, "Collar", "Polo");
  await main.getByRole("button", { name: "Save style" }).click();
  await expect(page).toHaveURL(/\/stock\/styles\/?$/);

  // 5. The list filtered by the department shows it.
  await pick(page, "Department", "Apparel · Men · Men polos");
  await expect(main.getByRole("link", { name: "Court Polo" })).toBeVisible();

  // 6. Retiring the department is refused while it holds an active style.
  await page.goto("/stock/styles/setup");
  await main.getByRole("listitem", { name: "Department Men polos", exact: true }).getByRole("button", { name: "Retire" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Retire" }).click();
  await expect(main.getByRole("alert").filter({ hasText: "Men polos cannot be retired. Move or discontinue its 1 active style first." })).toBeVisible();

  // 7. The stock report by product level opens.
  await page.goto("/stock/reports?report=product-level");
  await expect(main.getByRole("heading", { name: "By product level" })).toBeVisible();

  // 8. A store user sees setup read-only.
  await switchTo(page, "Priya Nair");
  await page.goto("/stock/styles/setup");
  await expect(main.getByRole("heading", { level: 1, name: "Product setup" })).toBeVisible();
  await expect(main.getByText("You can view this but not change it.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Add division" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Add field" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Retire" })).toHaveCount(0);
});

import { expect, pick, reload, signInAs, switchTo, test } from "./flow";
import { makingUrl, openTab, rowWith } from "./making";

// Plan Phase 5 S5.19 (ADR-044..052): tech packs (S5.2, S5.8), the cost sheet with colour lines (S5.3, S5.9, S5.21) and
// sample stage + tech-pack version (S5.5). Seed: TP-000001 Pace Tee v1 approved, TP-000002 v2 draft, TP-000004 Shift Hoodie
// v1 in review; SMP-000009 a Pace Tee fit sample waiting on the designer.

const V2 = makingUrl("tech-packs", "tp-pace-tee-v2");

test("the designer auto-grades a measurement on Pace Tee v2, notes the change and sends it; the founder approves it from Needs attention; v1 is superseded", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");
  const views = main.getByRole("tablist", { name: "Tech pack views" });
  await signInAs(page, "Kabir Menon");

  await page.goto(V2);
  await expect(main.getByRole("heading", { level: 1, name: "Pace Tee v2" })).toBeVisible();
  await expect(main.getByText("A draft: the designer is still working on it.")).toBeVisible();
  await main.getByRole("link", { name: "Edit the draft" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Edit Pace Tee v2" })).toBeVisible();

  // Auto-grade the chest from M = 53 cm, 2 cm per size: XS 49 … XXL 59.
  const chest = main.getByRole("group", { name: "Measurement 1" });
  await expect(chest.getByLabel("Code")).toHaveValue("CH");
  await expect(async () => {
    await chest.getByLabel("Base value").fill("53");
    await chest.getByLabel("Step per size").fill("2");
    await chest.getByRole("button", { name: "Auto-grade" }).click();
    await expect(chest.getByLabel("XS", { exact: true })).toHaveValue("49", { timeout: 500 });
  }).toPass();
  await expect(chest.getByLabel("M", { exact: true })).toHaveValue("53");
  await expect(chest.getByLabel("XXL", { exact: true })).toHaveValue("59");
  // Auto-grade with no step is refused in words, and the graded values stay.
  await chest.getByLabel("Step per size").fill("");
  await chest.getByRole("button", { name: "Auto-grade" }).click();
  await expect(main.getByText("Auto-grade needs a base value and an increment as numbers.")).toBeVisible();
  await expect(chest.getByLabel("XS", { exact: true })).toHaveValue("49");

  await main.getByLabel("What changed in this version").fill("Chest graded 2 cm per size from 53 cm at M");
  await main.getByRole("button", { name: "Save the draft" }).click();
  await expect(page).toHaveURL(/\/making\/tech-packs\/view\/?\?id=tp-pace-tee-v2$/);
  const pom = main.getByRole("table", { name: "Version 2 of Pace Tee measurements in cm" });
  const ch = rowWith(page, pom, "CH");
  await expect(ch.getByRole("cell").nth(3)).toHaveText("49");
  await expect(ch.getByRole("cell").last()).toHaveText("59");
  await expect(main.getByText("Chest graded 2 cm per size from 53 cm at M")).toBeVisible();

  // The designer sends it; she cannot approve it herself.
  await main.getByRole("button", { name: "Send for approval" }).click();
  await expect(main.getByText("Waiting for the founder to approve or send it back.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Edit the draft" })).toHaveCount(0);

  // The founder finds it in Needs attention and approves it.
  await switchTo(page, "Sujith");
  await page.goto("/needs-attention");
  const item = main.getByRole("link").filter({ hasText: "Tech pack TP-000002 v2 is waiting for your approval" });
  await expect(item).toHaveCount(1);
  await item.click();
  await expect(page).toHaveURL(/\/making\/tech-packs\/view\/?\?id=tp-pace-tee-v2$/);
  await main.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(main.getByText("Approved: production can start from this version. It is read-only.")).toBeVisible();
  await reload(page);
  await expect(main.getByText("Approved: production can start from this version. It is read-only.")).toBeVisible();

  // Versions: v2 approved, v1 superseded; the item has left Needs attention.
  await openTab(views, "Versions & history");
  const versions = main.getByRole("table", { name: "Every version of Pace Tee" });
  await expect(rowWith(page, versions, "TP-000002")).toContainText("Approved");
  await expect(rowWith(page, versions, "TP-000001")).toContainText("Superseded");
  await page.goto(makingUrl("tech-packs", "tp-pace-tee-v1"));
  await expect(main.getByText("A newer version has replaced this one. It is kept for the record.")).toBeVisible();
  await page.goto("/needs-attention");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(main.getByRole("link").filter({ hasText: "Tech pack TP-000002" })).toHaveCount(0);

  // The approved pack is read-only for the designer; she may start v3.
  await switchTo(page, "Kabir Menon");
  await page.goto("/making/tech-packs/edit?id=tp-pace-tee-v2");
  await expect(main.getByText("Only a draft can be edited. Start a new version to change an approved pack.")).toBeVisible();
  await expect(main.getByRole("button", { name: "Save the draft" })).toHaveCount(0);
  await page.goto(V2);
  await expect(main.getByRole("button", { name: "New version" })).toBeVisible();
});

test("the founder sends the Shift Hoodie pack back with a comment; an empty comment is not accepted; it is a draft again", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");
  await page.goto(makingUrl("tech-packs", "tp-shift-hoodie-v1"));
  await expect(main.getByText("Waiting for the founder to approve or send it back.")).toBeVisible();
  await main.getByRole("button", { name: "Return with comment" }).click();
  const dialog = page.getByRole("dialog", { name: "Send this tech pack back?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Return to draft" })).toBeDisabled();
  await dialog.getByLabel("Your reason").fill("Hood depth 2 cm more, please");
  await dialog.getByRole("button", { name: "Return to draft" }).click();
  await expect(dialog).toBeHidden();
  await expect(main.getByText("A draft: the designer is still working on it.")).toBeVisible();
  // The founder may edit a draft but no longer sees Approve.
  await expect(main.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  await reload(page);
  await expect(main.getByText("A draft: the designer is still working on it.")).toBeVisible();
});

test("the cost sheet shows the cost per garment in rupees with paise; picking another colour swaps the jersey line", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Kabir Menon");
  await page.goto(makingUrl("tech-packs", "tp-pace-tee-v1"));
  await expect(main.getByRole("heading", { level: 1, name: "Pace Tee v1" })).toBeVisible();
  await openTab(main.getByRole("tablist", { name: "Tech pack views" }), "Cost sheet");

  const fact = (label: string) => main.locator('[data-slot="fact-cell"]').filter({ has: page.getByText(label, { exact: true }) }).locator("dd").first();
  await expect(fact("Cost per garment")).toHaveText(/^₹[\d,]+\.\d{2}$/);
  await expect(fact("Materials total")).toHaveText(/^₹[\d,]+\.\d{2}$/);
  await expect(fact("Cut-make-trim")).toHaveText("₹165.00");

  const lines = main.getByRole("table", { name: "Cost of materials per garment" });
  const colours = main.getByRole("tablist", { name: "Colour" });
  // The first colour (Ember) is picked: its jersey and the all-colour care label are costed, no other jersey.
  await expect(colours.getByRole("tab", { name: "Ember" })).toHaveAttribute("aria-selected", "true");
  await expect(rowWith(page, lines, "Single jersey 180 gsm · Ember")).toHaveCount(1);
  await expect(rowWith(page, lines, "Printed care label")).toHaveCount(1);
  await expect(rowWith(page, lines, "Single jersey 180 gsm · Bone")).toHaveCount(0);

  await openTab(colours, "Bone");
  await expect(rowWith(page, lines, "Single jersey 180 gsm · Bone")).toHaveCount(1);
  await expect(rowWith(page, lines, "Single jersey 180 gsm · Ember")).toHaveCount(0);
  await expect(rowWith(page, lines, "Printed care label")).toHaveCount(1);
  await expect(fact("Cost per garment")).toHaveText(/^₹[\d,]+\.\d{2}$/);
});

test("a fit sample is approved by the designer then the founder; a PP sample at tech-pack v2 goes the same way and shows its stage and version", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");

  // Sourcing asks Kavya for a PP sample of the Pace Tee at v2 and marks it arrived.
  await page.goto("/buying/samples/new");
  await pick(page, "Material", "Pace Tee, stitched · Ember");
  await pick(page, "Supplier", "Kavya Apparels Tiruppur");
  await pick(page, "Stage (optional)", "PP");
  await main.getByLabel("Tech-pack version (optional)").fill("2");
  await main.getByRole("button", { name: "Ask the supplier for a sample" }).click();
  await expect(page).toHaveURL(/\/buying\/samples\/view\/?\?id=/);
  const ppUrl = page.url();
  await main.getByRole("button", { name: "The sample has arrived" }).click();
  await expect(main.getByText(/Waiting for .*, the designer\./)).toBeVisible();

  // The founder cannot go first.
  await switchTo(page, "Sujith");
  await expect(main.getByText(/Waiting for .*, the designer\./)).toBeVisible();
  await expect(main.getByRole("button", { name: "Approve as founder" })).toHaveCount(0);

  // The designer approves the fit sample and the PP sample.
  await switchTo(page, "Kabir Menon");
  for (const url of ["/buying/samples/view?id=smp-009", ppUrl]) {
    await page.goto(url);
    await main.getByRole("button", { name: "Approve as designer" }).click();
    await expect(main.getByText(/^Approved by Kabir Menon on /)).toBeVisible();
    await expect(main.getByRole("button", { name: "Approve as founder" })).toHaveCount(0);
  }

  // Then the founder.
  await switchTo(page, "Sujith");
  for (const url of ["/buying/samples/view?id=smp-009", ppUrl]) {
    await page.goto(url);
    await main.getByRole("button", { name: "Approve as founder" }).click();
    await expect(main.getByText("Both approvals are in, so this material can go into bulk orders.")).toBeVisible();
  }
  await expect(main.getByText("PP", { exact: true })).toBeVisible();
  await expect(main.getByText("v2", { exact: true })).toBeVisible();

  // The v2 tech pack lists both samples with stage, version and state.
  await page.goto(V2);
  await openTab(main.getByRole("tablist", { name: "Tech pack views" }), "Samples");
  const samples = main.getByRole("table", { name: "Samples of Pace Tee" });
  const fit = rowWith(page, samples, "SMP-000009");
  await expect(fit).toContainText("Fit");
  await expect(fit).toContainText("v1");
  await expect(fit).toContainText("Approved");
  const pp = samples.getByRole("row").filter({ hasText: "PP" }).filter({ hasText: "v2" });
  await expect(pp).toHaveCount(1);
  await expect(pp).toContainText("Approved");
});

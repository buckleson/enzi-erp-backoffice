import { type Page } from "@playwright/test";
import { expect, localDate, pick, signInAs, switchTo, test } from "./flow";

// Plan S-G.21 (wave G, ADR-039, ADR-041, ADR-043): supplier details on the PO print, "Send to supplier" into the demo outbox,
// an RFQ print without prices, a late reason, a late-penalty debit note, a receipt counted in rolls, and the audit trail.

const SHREE = { id: "sup-shree", name: "Shree Textiles Surat" };

/** Opens a PO's view page and waits for its number in the eyebrow. */
async function openPo(page: Page, id: string, number: string) {
  await page.goto(`/buying/purchase-orders/view?id=${id}`);
  await expect(page.getByRole("main").getByText(number, { exact: true }).first()).toBeVisible();
}

test("supplier address, GSTIN and a second contact show on the PO print; Send to supplier writes demo rows once a day; the RFQ print has no prices", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");

  // 1. Edit the supplier: address, GSTIN and a second contact with a phone.
  await page.goto(`/buying/suppliers/edit?id=${SHREE.id}`);
  await expect(main.getByRole("heading", { level: 1, name: `Edit ${SHREE.name}` })).toBeVisible();
  // A wrong GSTIN is refused with a field error.
  await expect(async () => {
    await main.getByLabel("GSTIN").fill("NOT-A-GSTIN");
    await expect(main.getByLabel("GSTIN")).toHaveValue("NOT-A-GSTIN", { timeout: 500 });
  }).toPass();
  await main.getByRole("button", { name: "Save supplier" }).click();
  await expect(page).toHaveURL(/\/buying\/suppliers\/edit/);
  await main.getByLabel("GSTIN").fill("24AAAPS1234C1Z9");
  await main.getByLabel("Address line 1").fill("Unit 7, E2E Textile Park");
  await main.getByLabel("City").fill("Surat");
  await main.getByLabel("State").fill("Gujarat");
  await main.getByLabel("PIN or postal code").fill("395010");
  await main.getByRole("button", { name: "Add a contact" }).click();
  await main.getByLabel("Contact 2").fill("Neeta Shah");
  await main.getByLabel("Contact phone 2").fill("+91 98200 11111");
  await main.getByRole("button", { name: "Save supplier" }).click();
  await expect(page).toHaveURL(/\/buying\/suppliers\/view\/?\?id=sup-shree/);

  // 2. The PO print of a committed Shree order shows the new address and GSTIN.
  await page.goto("/buying/purchase-orders/print?id=po-in-000216");
  await expect(main.getByText(/Unit 7, E2E Textile Park.*Surat.*Gujarat.*395010/)).toBeVisible();
  await expect(main.getByText("GSTIN 24AAAPS1234C1Z9", { exact: true })).toBeVisible();

  // 3. Send to supplier: email to the main contact and WhatsApp to the new one.
  await openPo(page, "po-in-000216", "PO-IN-000216");
  await expect(main.getByRole("region", { name: "Sent (demo)" })).toHaveCount(0);
  await main.getByRole("button", { name: "Send to supplier" }).click();
  const dialog = page.getByRole("dialog", { name: `Send to ${SHREE.name}` });
  await expect(dialog.getByText(/purchase-orders\/print\/?\?id=po-in-000216/)).toBeVisible();
  // Nothing chosen: Send is off.
  await expect(dialog.getByRole("button", { name: "Send (demo)" })).toBeDisabled();
  // The new contact has no email, so that box is off.
  await expect(dialog.getByRole("checkbox", { name: "Email to Neeta Shah" })).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "Email to Ravi Shah" }).check();
  await dialog.getByRole("checkbox", { name: "WhatsApp to Neeta Shah" }).check();
  await dialog.getByRole("button", { name: "Send (demo)" }).click();
  await expect(dialog).toBeHidden();
  const log = main.getByRole("region", { name: "Sent (demo)" });
  await expect(log.getByRole("listitem")).toHaveCount(2);
  await expect(log).toContainText("Ravi Shah · Email · shree@example.com");
  await expect(log).toContainText("Neeta Shah · WhatsApp · +91 98200 11111");

  // 4. The same send again today: both are marked and cannot be picked; nothing new is written.
  await main.getByRole("button", { name: "Send to supplier" }).click();
  await expect(dialog.getByRole("checkbox", { name: "Email to Ravi Shah" })).toBeDisabled();
  await expect(dialog.getByRole("checkbox", { name: "WhatsApp to Neeta Shah" })).toBeDisabled();
  await expect(dialog.getByText("Already sent today")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await expect(dialog).toBeHidden();
  await expect(log.getByRole("listitem")).toHaveCount(2);

  // 5. The RFQ print of a request that already has quotes in shows no prices.
  await page.goto("/buying/quotes/print?id=rfq-001");
  await expect(main.getByRole("heading", { level: 1, name: "Request for quotation" })).toBeVisible();
  await expect(main.getByText("RFQ-000001").first()).toBeVisible();
  await expect(main.locator("thead")).not.toContainText(/rate|price|amount|total/i);
  await expect(main).not.toContainText(/[₹€$]\s?\d/);
});

/** Records "Material delay" with a note on PO-IN-000211 (Shree, shipped, due 12 Dec 2026, nothing received: late from 13 Dec 2026 on). */
async function recordLateReason(page: Page) {
  const main = page.getByRole("main");
  await openPo(page, "po-in-000211", "PO-IN-000211");
  await main.getByRole("button", { name: "Record late reason" }).click();
  const dialog = page.getByRole("dialog", { name: "Record late reason" });
  // "Other" needs a note.
  await pick(page, dialog.getByRole("combobox", { name: "Reason" }), "Other");
  await dialog.getByRole("button", { name: "Save reason" }).click();
  await expect(dialog.getByText("Say what the reason is when you choose Other.")).toBeVisible();
  await pick(page, dialog.getByRole("combobox", { name: "Reason" }), "Material delay");
  await dialog.getByLabel("Note").fill("Yarn stuck at the dyer");
  await dialog.getByRole("button", { name: "Save reason" }).click();
  await expect(dialog).toBeHidden();
}

/** The Needs-attention row of the late PO-IN-000211. */
const lateItem = (page: Page) => page.getByRole("main").getByRole("link").filter({ hasText: /PO-IN-000211 from Shree Textiles Surat is \d+ days? late/ });

test("a late reason recorded on a late PO shows on the PO and in its history", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await page.goto("/needs-attention");
  await expect(lateItem(page)).toHaveCount(1);

  await recordLateReason(page);
  await expect(main.locator('[aria-label="Late delivery"]')).toContainText("Late: Material delay (Yarn stuck at the dyer) · Aditi Rao");
  await expect(main.getByText(/^Late: Material delay \(Yarn stuck at the dyer\) · Aditi Rao$/).last()).toBeVisible();
  // An order that is not late offers no late reason (PO-IN-000219 is a draft due in January).
  await openPo(page, "po-in-000219", "PO-IN-000219");
  await expect(main.getByRole("button", { name: "Record late reason" })).toHaveCount(0);
});

test("the late-po item shows the recorded late reason on Needs attention and on the sourcing owner's Today card", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Aditi Rao");
  await page.goto("/needs-attention");
  await expect(lateItem(page)).toHaveCount(1);
  await expect(lateItem(page)).toContainText("No reason recorded");
  await recordLateReason(page);
  await page.goto("/needs-attention");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(lateItem(page)).toContainText("Late: Material delay (Yarn stuck at the dyer)");
  await expect(lateItem(page)).not.toContainText("No reason recorded");

  // Today shows one card at a time: put cards off with "Later today" until the late PO is the card, then read its reason.
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Aditi$/);
  const card = main.getByLabel("Needs you now");
  const title = card.getByRole("heading", { level: 2 });
  await expect(title).toBeVisible();
  const total = Number((await main.getByText(/^0 done · 0 for later · \d+ to go$/).textContent())!.match(/(\d+) to go/)![1]);
  for (let i = 0; i < total && !/PO-IN-000211 from Shree Textiles Surat is \d+ days? late/.test((await title.textContent()) ?? ""); i++) {
    const before = (await title.textContent())!;
    await card.getByRole("button", { name: "Later today" }).click();
    await expect(title).not.toHaveText(before);
  }
  await expect(title).toHaveText(/PO-IN-000211 from Shree Textiles Surat is \d+ days? late/);
  await expect(card).toContainText("Late: Material delay (Yarn stuck at the dyer)");
});

test("a PO received a week late under a contract with penalty terms raises one penalty debit note, then the button is gone", async ({ page }) => {
  test.setTimeout(120_000);
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");

  // 1. Give the Shree contract penalty terms through the UI (the seed has none).
  await page.goto("/buying/contracts/edit?id=ct-shree-jersey");
  await expect(async () => {
    await main.getByLabel("Late penalty % per week").fill("0.5");
    await expect(main.getByLabel("Late penalty % per week")).toHaveValue("0.5", { timeout: 500 });
  }).toPass();
  await main.getByLabel("Cap %").fill("5");
  await main.getByRole("button", { name: "Save contract" }).click();
  await expect(page).toHaveURL(/\/buying\/contracts\/view\/?\?id=ct-shree-jersey/);

  // 2. PO-IN-000212 (ordered 14 Nov 2026, due 5 Dec 2026) gets a delivery today: at least a whole week late.
  await openPo(page, "po-in-000212", "PO-IN-000212");
  await expect(main.getByRole("button", { name: "Raise penalty debit note" })).toHaveCount(0);
  await page.goto("/buying/receipts/new?po=po-in-000212");
  await expect(main.getByLabel("Quantity received, line 1")).toBeVisible();
  await expect(main.getByLabel("Date it arrived")).toHaveValue(localDate());
  await expect(async () => {
    await main.getByLabel("Quantity received, line 1").fill("100");
    await expect(main.getByLabel("Quantity received, line 1")).toHaveValue("100", { timeout: 500 });
  }).toPass();
  await main.getByLabel("Shipped per dispatch note, line 1").fill("100");
  await main.getByRole("button", { name: "Post this receipt" }).click();
  await expect(page).toHaveURL(/\/buying\/receipts\/view\/?\?id=/);

  // 3. The PO offers the penalty once; a double click raises one note.
  await page.goto("/buying/returns");
  const notes = main.getByRole("link", { name: /^DN-\d+$/ });
  await expect(notes.first()).toBeVisible();
  const before = await notes.count();
  await openPo(page, "po-in-000212", "PO-IN-000212");
  const late = main.locator('[aria-label="Late delivery"]');
  await expect(late).toContainText(/The contract allows a penalty of ₹[\d,.]+ for the late delivery\./);
  const raise = late.getByRole("button", { name: "Raise penalty debit note" });
  await raise.dblclick();
  await expect(raise).toHaveCount(0);
  await expect(late).toContainText(/Penalty raised on DN-/);
  const dn = (await late.getByRole("link").first().textContent())!.trim();

  // Exactly one debit note for the order, and it is the penalty.
  await page.goto("/buying/returns");
  await expect(main.getByRole("link", { name: dn })).toHaveCount(1);
  await expect(notes).toHaveCount(before + 1);
  await main.getByRole("link", { name: dn }).click();
  await expect(main.getByText(/Late delivery penalty: \d+ days/)).toBeVisible();
  await expect(main.getByText("Late delivery penalty on PO-IN-000212 under Jersey and rib rate agreement.")).toBeVisible();

  // After a reload the button stays gone.
  await openPo(page, "po-in-000212", "PO-IN-000212");
  await expect(late).toContainText(`Penalty raised on ${dn}`);
  await expect(main.getByRole("button", { name: "Raise penalty debit note" })).toHaveCount(0);
});

test("a receipt line counted in rolls posts metres in the order's unit", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");
  // PO-IN-000213: 500 m of Cotton twill 240 gsm in Sage (60 m a roll), shipped.
  await page.goto("/buying/receipts/new?po=po-in-000213");
  const qty = main.getByLabel("Quantity received, line 1");
  await expect(qty).toBeVisible();
  await pick(page, main.getByRole("combobox", { name: "Counted in, line 1" }), "roll");
  await expect(async () => {
    await qty.fill("4");
    await expect(qty).toHaveValue("4", { timeout: 500 });
  }).toPass();
  await main.getByLabel("Shipped per dispatch note, line 1").fill("4");
  await expect(main.getByText("= 240 m").first()).toBeVisible();
  await main.getByRole("button", { name: "Post this receipt" }).click();
  await expect(page).toHaveURL(/\/buying\/receipts\/view\/?\?id=/);
  const row = main.getByRole("row").filter({ hasText: "Cotton twill 240 gsm" });
  await expect(row.first()).toContainText(/240(\.00)? m/);

  // The order counts 240 m received.
  await openPo(page, "po-in-000213", "PO-IN-000213");
  await expect(main).toContainText(/240(\.00)? m/);
});

test("after the founder changes a PO price, the audit trail shows old → new to the founder and the auditor; the store manager is refused", async ({ page }) => {
  const main = page.getByRole("main");
  await signInAs(page, "Sujith");
  // Seeding writes nothing to the trail.
  await page.goto("/settings/audit");
  await expect(main.getByText("No changes recorded.")).toBeVisible();

  await page.goto("/buying/purchase-orders/edit?id=po-in-000219");
  const rate = main.getByLabel("Rate, line 1");
  await expect(rate).toHaveValue("282");
  await expect(async () => {
    await rate.fill("290");
    await expect(rate).toHaveValue("290", { timeout: 500 });
  }).toPass();
  await main.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/buying\/purchase-orders\/view\/?\?id=po-in-000219/);

  const check = async () => {
    await page.goto("/settings/audit");
    const row = main.getByRole("row").filter({ hasText: "po-in-000219" }).filter({ hasText: "lines" });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Sujith");
    const lines = row.getByRole("listitem").filter({ hasText: /^lines: / });
    await lines.getByRole("button", { name: "Show all" }).click();
    await expect(lines).toContainText(/^lines: .*"rate":282.* → .*"rate":290/);
  };
  await check();
  await switchTo(page, "Anil Mehta");
  await check();
  await switchTo(page, "Priya Nair");
  await page.goto("/settings/audit");
  await expect(main.getByText("You cannot open the audit trail.")).toBeVisible();
  await expect(main.getByRole("row").filter({ hasText: "po-in-000219" })).toHaveCount(0);
});

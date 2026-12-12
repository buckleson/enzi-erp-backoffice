import { type Page } from "@playwright/test";
import { expect, pick, switchTo, signInAs, test } from "./flow";

// Plan S4.5.1 (ADR-035) inbound: an arrival with a document missing → its receipt through "Receive goods" → QC release on the
// inspection page → put away on /warehouse/putaway with the suggestion; "Other bin" into a full bin is refused. The missing-document
// item goes to sourcing (Needs attention) and clears once the arrival is received.

const PO = "PO-IN-000223"; // the seeded Drift Jogger work order in production at Bhiwandi
const SKU = "Flex Jogger · Charcoal · M";
const BHIWANDI = "/stock/locations/view?id=loc-bhiwandi";

/** "Pieces now" on the Bhiwandi location page for one bin ("12" or "12 of 12" once a maximum is set). */
async function piecesIn(page: Page, bin: string): Promise<string> {
  const main = page.getByRole("main");
  await page.goto(BHIWANDI);
  const row = main.getByRole("table", { name: /^\d+ bins$/ }).getByRole("row").filter({ has: page.getByRole("cell", { name: bin, exact: true }) });
  await expect(row).toHaveCount(1);
  return (await row.getByRole("cell").nth(2).textContent())!.trim();
}

/** The put-away card of the ready pieces of one SKU. */
const putawayRow = (page: Page, sku: string) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: sku }).filter({ hasText: /ready · / });

test("arrival missing a document → Receive goods → QC passes → put away by suggestion; a full bin is refused under Other bin", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");

  // 1. Rajesh records the gate entry without the certificate of origin. Nothing chosen is refused first.
  await signInAs(page, "Rajesh Patil");
  await page.goto("/warehouse/arrivals");
  await main.getByRole("link", { name: "Record an arrival" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Record an arrival" })).toBeVisible();
  await main.getByRole("button", { name: "Record arrival" }).click();
  await expect(main.getByRole("alert")).toHaveText("Choose the order this delivery is for.");
  await pick(page, "Purchase order", new RegExp(`^${PO} · `));
  await main.getByLabel("Vehicle number").fill("MH04 E2E 0001");
  await main.getByLabel("Carrier", { exact: true }).fill("VRL Logistics");
  await main.getByLabel("LR or airway bill number").fill("VRL-E2E-1");
  await main.getByLabel("Cartons").fill("4");
  for (const doc of ["Commercial invoice", "Packing list", "Bill of lading / airway bill", "Customs bill of entry", "Insurance certificate", "Inspection certificate"]) {
    await main.getByRole("checkbox", { name: doc }).check();
  }
  await expect(main.getByRole("checkbox", { name: "Certificate of origin" })).not.toBeChecked();
  await main.getByRole("button", { name: "Record arrival" }).click();
  await expect(page).toHaveURL(/\/warehouse\/arrivals\/view\/?\?id=/);
  const arrival = (await main.getByRole("heading", { level: 1 }).textContent())!.trim();
  expect(arrival).toMatch(/^ARR-\d{4,}$/);
  const arrivalUrl = page.url();
  await expect(main.getByRole("status").filter({ hasText: "Documents missing" })).toContainText("Certificate of origin");
  await expect(main.getByText("Waiting to receive", { exact: true })).toBeVisible();

  // 2. The missing documents are sourcing's to chase (Aditi), not the warehouse's.
  const docsTitle = `Arrival ${arrival} for ${PO} is missing: Certificate of origin`;
  await page.goto("/needs-attention");
  const docsItem = main.getByRole("link").filter({ hasText: docsTitle });
  await expect(docsItem).toHaveCount(1);
  await expect(docsItem).toContainText("Aditi Rao");
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Rajesh$/);
  await expect(main.getByText(docsTitle)).toHaveCount(0);

  // 3. Receive goods: the receipt form keeps the arrival; 40 M pieces go to awaiting inspection.
  await page.goto(arrivalUrl);
  await main.getByRole("link", { name: "Receive goods" }).click();
  await expect(page).toHaveURL(/\/buying\/receipts\/new\/?\?po=po-in-000223&arrival=/);
  await page.getByLabel("Quantity received, line 1").fill("40");
  await page.getByLabel("Size M, line 1", { exact: true }).fill("40");
  await page.getByRole("button", { name: "Post this receipt" }).click();
  await expect(page).toHaveURL(/\/buying\/receipts\/view\/?\?id=/);
  const grn = (await main.getByText(/^GRN-\d{6}$/).first().textContent())!.trim();
  await expect(main.getByText(`Documents still missing for ${arrival}: Certificate of origin.`)).toBeVisible();
  await expect(main.getByRole("link", { name: arrival })).toBeVisible();
  // Received, the arrival leaves the attention list (receiving is not blocked by the papers).
  await page.goto(arrivalUrl);
  await expect(main.getByRole("heading", { level: 1, name: arrival })).toBeVisible();
  await expect(main.getByText("Waiting to receive", { exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Receive goods" })).toHaveCount(0);
  await page.goto("/needs-attention");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(main.getByText(docsTitle)).toHaveCount(0);

  // The warehouse cannot release the pieces.
  await page.goto("/stock/inspection");
  const queue = main.getByRole("table", { name: `Stock waiting on ${grn}` });
  await expect(queue).toBeVisible();
  await expect(queue.getByRole("button", { name: /^Pass / })).toHaveCount(0);

  // 4. Meera passes all 40 on the inspection page.
  await switchTo(page, "Meera Iyer");
  const waiting = queue.getByRole("row").filter({ has: page.getByRole("rowheader", { name: SKU, exact: true }) }).filter({ hasText: "Awaiting inspection" });
  await expect(waiting.getByRole("cell").nth(3)).toHaveText("40");
  await queue.getByRole("textbox", { name: `Pieces to release, ${SKU} Awaiting inspection` }).fill("40");
  await queue.getByRole("button", { name: `Pass ${SKU} Awaiting inspection` }).click();
  await expect(waiting).toHaveCount(0);

  // 5. The released pieces wait for a bin at Bhiwandi with a suggestion.
  await switchTo(page, "Rajesh Patil");
  await page.goto("/warehouse/putaway");
  const row = putawayRow(page, SKU);
  await expect(row).toHaveCount(1);
  const qty = Number((await row.getByText(/^\d+ pieces$/).textContent())!.match(/^\d+/)![0]);
  expect(qty).toBeGreaterThanOrEqual(40);
  const firstSuggestion = (await row.getByText(/^Suggested: /).textContent())!;
  const natural = firstSuggestion.match(/^Suggested: ([A-Z]-\d{2}-\d{2}) \(/)![1]; // a bin already holding Flex Jogger Charcoal

  // 6. Sujith fills that bin to its rule: max pieces = what it holds now.
  await switchTo(page, "Sujith");
  const holds = Number(await piecesIn(page, natural));
  expect(holds).toBeGreaterThan(0);
  await page.goto("/stock/locations/edit?id=loc-bhiwandi");
  let index = 0;
  for (let i = 1; ; i++) {
    const code = main.getByLabel(`Bin ${i} code`, { exact: true });
    await expect(code).toBeVisible();
    if ((await code.inputValue()) === natural) {
      index = i;
      break;
    }
  }
  await main.getByLabel(`Bin ${index} max pieces`, { exact: true }).fill(String(holds));
  await main.getByRole("button", { name: "Save location" }).click();
  await expect(page).toHaveURL(/\/stock\/locations\/view\/?\?id=loc-bhiwandi/);
  expect(await piecesIn(page, natural)).toBe(`${holds} of ${holds}`);

  // 7. Rajesh: the suggestion moves off the full bin; typing the full bin under "Other bin" is refused and posts nothing.
  await switchTo(page, "Rajesh Patil");
  await page.goto("/warehouse/putaway");
  await expect(row.getByText(/^Suggested: /)).not.toContainText(`${natural} (`);
  const suggestion = (await row.getByText(/^Suggested: /).textContent())!;
  const parts = [...suggestion.matchAll(/([A-Z]-\d{2}-\d{2}) \((\d+)\)/g)].map((m) => ({ bin: m[1], qty: Number(m[2]) }));
  expect(parts.reduce((n, p) => n + p.qty, 0)).toBe(qty);
  await row.getByRole("button", { name: "Other bin" }).click();
  const scan = row.getByRole("textbox", { name: `Scan or type a bin for ${SKU}` });
  await scan.fill(natural.toLowerCase()); // typed codes match whatever the case
  await scan.press("Enter");
  await expect(row.getByText(`Bin ${natural} has room for 0 more pieces, not ${qty}.`)).toBeVisible();
  await expect(row.getByText(/^\d+ pieces$/)).toHaveText(`${qty} pieces`);
  // A bin that does not exist is refused too.
  await scan.fill("Z-99-99");
  await scan.press("Enter");
  await expect(row.getByText("Choose bins that belong to this place.")).toBeVisible();
  await expect(row.getByText(/^\d+ pieces$/)).toHaveText(`${qty} pieces`);

  // 8. Accept the suggestion: the row leaves the queue and the bins hold the pieces.
  const before = await Promise.all(parts.map(async (p) => Number((await piecesIn(page, p.bin)).split(" ")[0])));
  await page.goto("/warehouse/putaway");
  await row.getByRole("button", { name: "Accept suggestion" }).click();
  await expect(row).toHaveCount(0);
  for (const [i, p] of parts.entries()) expect(Number((await piecesIn(page, p.bin)).split(" ")[0])).toBe(before[i] + p.qty);
  // The full bin did not move.
  expect(await piecesIn(page, natural)).toBe(`${holds} of ${holds}`);
});

import { type Locator, type Page } from "@playwright/test";
import { expect, switchTo, signInAs, test } from "./flow";

// Plan S4.5.1 (ADR-035) transfer batches and store receiving: a batch of requested transfers → a short pick with a reason
// (a PickShort, and a "count bin" item on the warehouse's Today) → cartons per store → carton labels → "Dispatch all".
// The store then receives on /m/receive by carton and piece scans, finishes short and resolves on the desktop.

const SHORT_SKU = "Flex Jogger · Charcoal · S";

/** Creates a batch from the requested transfers to `stores` (every other one unticked); returns the batch URL and number per store. */
async function newBatch(page: Page, stores: string[]) {
  const main = page.getByRole("main");
  await page.goto("/warehouse/transfer-batches");
  await main.getByRole("link", { name: /^New batch/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "New batch" })).toBeVisible();
  await expect(main.getByText(/^Next dispatch: (Tue|Fri) \d{4}-\d{2}-\d{2} \(demo\)$/)).toBeVisible();
  const choices = main.locator("label").filter({ has: page.getByRole("checkbox") });
  await expect(choices.first()).toBeVisible();
  const numbers: Record<string, string> = {};
  // Requested transfers are preselected; untick those for other stores (a store may have two: keep its first).
  for (const label of await choices.all()) {
    const box = label.getByRole("checkbox");
    await expect(box).toBeChecked();
    const text = (await label.textContent())!;
    const store = stores.find((s) => text.includes(s));
    if (store && !numbers[store]) numbers[store] = text.match(/TR-\d{6}/)![0];
    else await box.uncheck();
  }
  expect(Object.keys(numbers).sort()).toEqual([...stores].sort());
  await main.getByRole("button", { name: "Create batch" }).click();
  await expect(page).toHaveURL(/\/warehouse\/transfer-batches\/view\/?\?id=/);
  const batch = (await main.getByRole("heading", { level: 1 }).textContent())!.trim();
  expect(batch).toMatch(/^TB-\d{4,}$/);
  return { url: page.url(), batch, numbers };
}

/** The cartons card of one transfer on a picked batch. */
const cartonsCard = (page: Page, number: string) =>
  page.getByRole("main").locator('[data-slot="card"]').filter({ has: page.getByRole("button", { name: `Save cartons for ${number}` }) });

/** The transfers table row of one transfer on the batch page. */
const batchRow = (page: Page, number: string) => page.getByRole("main").getByRole("table").first().getByRole("row").filter({ has: page.getByRole("link", { name: number, exact: true }) });

/** Picked column of the batch's transfers table, as a number. */
async function pickedOf(row: Locator) {
  return Number(await row.getByRole("cell").nth(3).textContent());
}

test("a batch of three requested transfers: short pick with a reason, cartons per store, carton labels, dispatch all", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");
  await signInAs(page, "Rajesh Patil");
  const stores = ["Delhi Khan Market store", "Bengaluru Indiranagar store", "Hyderabad Jubilee Hills store"];
  const { url, batch, numbers } = await newBatch(page, stores);
  await expect(main.getByRole("table").first().getByRole("row")).toHaveCount(4); // header + 3
  const asked: Record<string, number> = {};
  for (const n of Object.values(numbers)) asked[n] = Number(await batchRow(page, n).getByRole("cell").nth(2).textContent());

  // The combined pick list, in walking order: short the first bin row of Flex Jogger Charcoal S (shared by two stores).
  const pickInputs = main.getByRole("spinbutton", { name: /^Picked / });
  await expect(pickInputs.first()).toBeVisible();
  const shortInput = main.getByRole("spinbutton", { name: new RegExp(`^Picked [A-Z]-\\d{2}-\\d{2} ${SHORT_SKU}$`) }).first();
  const shortName = (await shortInput.getAttribute("id"))!;
  const label = (await main.locator(`label[for="${shortName}"]`).textContent())!.trim();
  const bin = label.match(/^Picked ([A-Z]-\d{2}-\d{2}) /)![1];
  const need = Number(await shortInput.inputValue());
  expect(need).toBeGreaterThan(2);
  await shortInput.fill(String(need - 2));
  const why = main.getByLabel(`Why short ${bin} ${SHORT_SKU}`, { exact: true });
  await expect(why).toBeVisible();
  // A short without a reason is refused; nothing is picked.
  const confirm = main.getByRole("button", { name: "Confirm picked" });
  await confirm.click();
  await expect(main.getByRole("alert")).toHaveText(new RegExp(`^Say why fewer than \\d+ pieces of ${SHORT_SKU} were picked\\.$`));
  await expect(confirm).toBeVisible();
  // A blank picked count is refused too.
  await shortInput.fill("");
  await confirm.click();
  await expect(main.getByRole("alert")).toHaveText("Enter the picked count for every row.");
  await shortInput.fill(String(need - 2));
  await why.fill("Two pieces torn at the seam");
  await confirm.click();
  await expect(main.getByText("Cartons per store")).toBeVisible();
  await expect(confirm).toHaveCount(0);

  // Exactly two pieces fewer than asked were picked across the batch.
  let picked = 0;
  for (const n of Object.values(numbers)) picked += await pickedOf(batchRow(page, n));
  expect(picked).toBe(Object.values(asked).reduce((a, b) => a + b, 0) - 2);

  // Dispatch before cartons is refused.
  await main.getByRole("button", { name: "Dispatch all" }).click();
  await expect(main.getByRole("alert")).toHaveText(/^Pack TR-\d{6} into cartons before dispatch\.$/);

  // Cartons per store: Khan Market's picked pieces split over two cartons, the others in one each.
  const [khan, ...rest] = stores.map((s) => numbers[s]);
  const khanCard = cartonsCard(page, khan);
  await khanCard.getByRole("button", { name: `Add carton to ${khan}` }).click();
  const c1 = khanCard.getByRole("spinbutton", { name: new RegExp(`^${khan}-C1 · `) });
  await expect(c1.first()).toBeVisible();
  const firstLine = c1.first();
  const firstSku = (await main.locator(`label[for="${await firstLine.getAttribute("id")}"]`).textContent())!.replace(`${khan}-C1 · `, "").trim();
  const firstQty = Number(await firstLine.inputValue());
  expect(firstQty).toBeGreaterThan(1);
  await firstLine.fill(String(firstQty - 1));
  await khanCard.getByRole("button", { name: `Add carton to ${khan}` }).click();
  await expect(khanCard.getByLabel(`${khan}-C2 · ${firstSku}`, { exact: true })).toHaveValue("1");
  await khanCard.getByRole("button", { name: `Save cartons for ${khan}` }).click();
  await expect(khanCard.getByText("Every picked piece is in a carton.")).toBeVisible();
  for (const n of rest) {
    const card = cartonsCard(page, n);
    await card.getByRole("button", { name: `Add carton to ${n}` }).click();
    await card.getByRole("button", { name: `Save cartons for ${n}` }).click();
    await expect(card.getByText("Every picked piece is in a carton.")).toBeVisible();
  }

  // The carton labels link opens the print sheet with Khan Market's two carton codes.
  await khanCard.getByRole("link", { name: "Print carton labels" }).click();
  await expect(page).toHaveURL(/\/warehouse\/labels\/print/);
  const labels = main.getByRole("list", { name: "Labels" });
  await expect.soft(labels.getByRole("listitem")).toHaveCount(2);
  await expect.soft(labels).toContainText(`${khan}-C1`);
  await expect.soft(labels).toContainText(`${khan}-C2`);
  await expect.soft(labels).toContainText("To Delhi Khan Market store");

  // Dispatch all: the batch and every transfer in it are on their way.
  await page.goto(url);
  await expect(main.getByRole("heading", { level: 1, name: batch })).toBeVisible();
  await main.getByRole("button", { name: "Dispatch all" }).click();
  await expect(main.getByRole("button", { name: "Dispatch all" })).toHaveCount(0);
  for (const n of Object.values(numbers)) await expect(batchRow(page, n).getByRole("cell").nth(4)).toHaveText("dispatched");
  for (const n of Object.values(numbers)) {
    await page.goto("/stock/transfers");
    await main.getByRole("link", { name: n, exact: true }).click();
    await expect(main.getByRole("heading", { level: 1, name: n })).toBeVisible();
    await expect(main.getByText("On the way", { exact: true }).first()).toBeVisible();
  }

  // The short pick is the warehouse's to count: Rajesh's Today has "count bin <bin>".
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Rajesh$/);
  await expect(main.getByText(new RegExp(`^2 pieces of ${SHORT_SKU} not found in ${bin}: count bin ${bin}$`, "i"))).toBeVisible();
  // ...and Needs attention names him as the owner.
  await page.goto("/needs-attention");
  await expect(main.getByRole("link").filter({ hasText: new RegExp(`^.*2 pieces of ${SHORT_SKU} not found in ${bin}`) })).toContainText("Rajesh Patil");
});

test("Priya receives a dispatched Bandra transfer on /m/receive by carton and pieces, finishes short, and resolves it on the desktop", async ({ page }) => {
  test.setTimeout(180_000);
  const main = page.getByRole("main");

  // Set-up through the UI (the seed has no dispatched transfer to Bandra): batch → pick all → two cartons → dispatch.
  await signInAs(page, "Rajesh Patil");
  const { numbers } = await newBatch(page, ["Mumbai Bandra store"]);
  const number = numbers["Mumbai Bandra store"];
  await main.getByRole("button", { name: "Confirm picked" }).click();
  const card = cartonsCard(page, number);
  await card.getByRole("button", { name: `Add carton to ${number}` }).click();
  const c1 = card.getByRole("spinbutton", { name: new RegExp(`^${number}-C1 · `) });
  await expect(c1).toHaveCount(2); // two SKUs on the transfer
  const skus: { name: string; qty: number }[] = [];
  for (const input of await c1.all()) {
    const name = (await main.locator(`label[for="${await input.getAttribute("id")}"]`).textContent())!.replace(`${number}-C1 · `, "").trim();
    skus.push({ name, qty: Number(await input.inputValue()) });
  }
  // C1 holds the first SKU, C2 the second.
  await card.getByLabel(`${number}-C1 · ${skus[1].name}`, { exact: true }).fill("0");
  await card.getByRole("button", { name: `Add carton to ${number}` }).click();
  await expect(card.getByLabel(`${number}-C2 · ${skus[1].name}`, { exact: true })).toHaveValue(String(skus[1].qty));
  await card.getByRole("button", { name: `Save cartons for ${number}` }).click();
  await expect(card.getByText("Every picked piece is in a carton.")).toBeVisible();
  await main.getByRole("button", { name: "Dispatch all" }).click();
  await expect(main.getByRole("button", { name: "Dispatch all" })).toHaveCount(0);
  expect(skus[1].qty).toBeGreaterThan(3);

  // The store user's handheld: open the transfer to her store.
  await switchTo(page, "Priya Nair");
  await page.goto("/m");
  await main.getByRole("link", { name: "Receive transfer" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Receive a transfer" })).toBeVisible();
  const total = skus[0].qty + skus[1].qty;
  await main.getByRole("button", { name: `${number} · from Bhiwandi warehouse · ${total} pieces` }).click();
  await expect(main.getByRole("heading", { level: 1, name: number })).toBeVisible();
  const scan = main.getByRole("textbox", { name: "Scan a carton or an item" });
  const line = (sku: string) => main.getByRole("listitem").filter({ hasText: sku });
  const banner = main.getByRole("alert");
  const send = async (code: string) => {
    await scan.fill(code);
    await scan.press("Enter");
    await expect(scan).toHaveValue("");
  };
  // Nothing counted yet.
  await expect(line(skus[0].name)).toContainText(`0 of ${skus[0].qty}`);

  // Carton C1 counts its whole line at once.
  await send(`${number}-C1`);
  await expect(line(skus[0].name)).toContainText(`${skus[0].qty} of ${skus[0].qty}`);
  await expect(line(skus[0].name)).not.toContainText("missing");
  // The same carton twice, an unknown carton and an item not on the transfer are refused without counting.
  await send(`${number}-C1`);
  await expect(banner).toHaveText("Carton already scanned");
  await send(`${number}-C9`);
  await expect(banner).toHaveText("Unknown carton");
  await send("ENZ-SS27-PACE-TEE-EMBER-M");
  await expect(banner).toHaveText("Wrong item");
  await expect(line(skus[0].name)).toContainText(`${skus[0].qty} of ${skus[0].qty}`);
  // A piece of a complete line is refused too.
  const code = (sku: string) => `ENZ-SS27-${sku.replace(/ · /g, "-").replace(/ /g, "-").toUpperCase()}`;
  await send(code(skus[0].name));
  await expect(banner).toHaveText("Already complete");

  // C2 is not scanned: its pieces are scanned one by one, all but three (one in lower case).
  const got = skus[1].qty - 3;
  for (let i = 0; i < got; i++) await send(i === 0 ? code(skus[1].name).toLowerCase() : code(skus[1].name));
  await expect(banner).toHaveCount(0);
  await expect(line(skus[1].name)).toContainText(`${got} of ${skus[1].qty}`);
  await expect(line(skus[1].name)).toContainText("3 missing");

  await main.getByRole("button", { name: "Finish" }).click();
  await expect(main.getByRole("status")).toHaveText("Received short — resolve on the desktop");

  // The resolve link opens the desktop transfer, received short.
  await main.getByRole("link", { name: `Open ${number} on the desktop` }).click();
  await expect(page).toHaveURL(/\/stock\/transfers\/view\/?\?id=/);
  const transferUrl = page.url();
  await expect(main.getByRole("heading", { level: 1, name: number })).toBeVisible();
  await expect(main.getByText("Received short", { exact: true }).first()).toBeVisible();

  // It has left the handheld list, and Priya's Today asks her to resolve it.
  await page.goto("/m/receive");
  await expect(main.getByRole("heading", { level: 1, name: "Receive a transfer" })).toBeVisible();
  await expect(main.getByRole("button", { name: new RegExp(`^${number} · `) })).toHaveCount(0);
  await page.goto("/today");
  const todayItem = main.getByText(`Transfer ${number} received 3 short: resolve the difference`, { exact: true });
  await expect(todayItem).toBeVisible();

  await page.goto(transferUrl);
  const row = main.getByRole("table").first().getByRole("row").filter({ hasText: skus[1].name });
  await expect(row.getByRole("cell")).toHaveText([skus[1].name, String(skus[1].qty), String(skus[1].qty), String(got), "3"]);
  await main.getByRole("button", { name: "Resolve the difference" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Found").fill("1");
  await sheet.getByLabel("Write off").fill("2");
  await sheet.getByLabel("Reason for the write-off").fill("Carton C2 opened in transit");
  await sheet.getByRole("button", { name: "Resolve the difference" }).click();
  await expect(sheet).toBeHidden();
  await expect(main.getByText("Closed", { exact: true }).first()).toBeVisible();
  await page.goto("/today");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/, Priya$/);
  await expect(todayItem).toHaveCount(0);
});

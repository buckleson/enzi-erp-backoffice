// S5.9 edges: tech pack "Cost sheet" tab - colour switching, rate sources, missing price / FX warnings, CMT conversion, gaps, % of MRP, local-today price validity.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";

import { AppProviders } from "@/src/data/providers";
import fxSeed from "@/src/data/seed/fx.json";
import { SESSION_KEY } from "@/src/data/session";

import { priceListRepo } from "../../buying/price-lists/data";
import { techPackRepo } from "./data";
import { TechPackDetail } from "./detail";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const as = (ui: ReactElement) => {
  localStorage.setItem(SESSION_KEY, "usr-kabir");
  return render(ui, { wrapper: AppProviders });
};
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const fact = (label: string) => screen.queryByText(label, { selector: "dt" })?.nextElementSibling?.textContent ?? null;
const table = () => screen.getByRole("table", { name: "Cost of materials per garment" });
const rowOf = (material: string) => within(table()).getByText(material).closest("tr") as HTMLElement;
const cells = (material: string) => within(rowOf(material)).getAllByRole("cell").map((c) => c.textContent);

const JERSEY = (colour: string) => `Single jersey 180 gsm · ${colour}`;
const CARE = "Printed care label";
const TWILL = "Cotton twill 240 gsm · Ember";
/** A negative gap of 566.44, shown with a minus sign (under target). */
const UNDER_566 = /^[−-]₹566\.44$/;
const rupees = (text: string | null) => Number((text ?? "").replace(/[₹,]/g, ""));

/** Opens Pace Tee v1 (or another pack) on the Cost sheet tab and waits until the masters have loaded. */
async function openCost(id = "tp-pace-tee-v1") {
  as(<TechPackDetail id={id} />);
  await screen.findByRole("heading", { level: 1 });
  openTab("Cost sheet");
  await screen.findByRole("table", { name: "Cost of materials per garment" });
}

/** Stores the exchange rates without any USD to INR (or INR to USD) rate. */
const dropUsdFx = () =>
  localStorage.setItem(
    "enzi:v1:fx",
    JSON.stringify(
      fxSeed
        .filter((r) => !((r.from === "USD" && r.to === "INR") || (r.from === "INR" && r.to === "USD")))
        .map((r) => ({ ...r, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" })),
    ),
  );

const addTwill = async () => {
  const pack = await techPackRepo.get("tp-pace-tee-v1");
  await techPackRepo.update("tp-pace-tee-v1", { bom: [...pack!.bom, { materialId: "mat-twl-ember", qtyPerGarment: 1.5, uom: "m" }] });
};

beforeAll(() => {
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => localStorage.clear());

describe("Cost sheet (AC 1): Pace Tee v1, colour-specific BOM", () => {
  it("first colour (Ember): the Ember jersey and the shared care label only, with agreed prices and amounts", async () => {
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    expect(screen.getByRole("tab", { name: "Ember", selected: true })).toBeInTheDocument();
    expect(cells(JERSEY("Ember"))).toEqual([JERSEY("Ember"), "0.28", "kg", "₹312.00", "Agreed price", "₹87.36"]);
    expect(cells(CARE)[4]).toBe("Agreed price");
    expect(within(table()).queryByText(JERSEY("Bone"))).toBeNull();
    expect(within(table()).queryByText(JERSEY("Charcoal"))).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("totals in paise: CMT in INR, materials 88.56, per garment 253.56, gaps negative (under target), 10.1% of MRP 2499", async () => {
    await openCost();
    await waitFor(() => expect(fact("Materials total")).toBe("₹88.56"));
    expect(fact("Cut-make-trim")).toBe("₹165.00");
    expect(fact("Cost per garment")).toBe("₹253.56");
    expect(fact("Gap to target")).toMatch(UNDER_566);
    expect(fact("Gap to style cost")).toMatch(UNDER_566);
    expect(fact("Gap to target")).not.toContain("+");
    expect(fact("% of MRP")).toBe("10.1%");
  });

  it("switching to Bone swaps the jersey line and keeps the shared care label", async () => {
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Bone" }), { button: 0 });
    await waitFor(() => expect(within(table()).getByText(JERSEY("Bone"))).toBeInTheDocument());
    expect(within(table()).queryByText(JERSEY("Ember"))).toBeNull();
    expect(within(table()).getByText(CARE)).toBeInTheDocument();
  });

  it("switching to Bone changes the totals when Bone has its own price", async () => {
    await priceListRepo.update("pl-shree-jer-bone", { rate: 400 });
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Bone" }), { button: 0 });
    // 400 x 0.28 = 112 + 1.2 = 113.2; + 165 = 278.2
    await waitFor(() => expect(fact("Materials total")).toBe("₹113.20"));
    expect(fact("Cost per garment")).toBe("₹278.20");
    expect(cells(JERSEY("Bone"))[3]).toBe("₹400.00");
  });

  it("switching to Charcoal (no price) gives a 'No price' row, a warning, and a total without it", async () => {
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Charcoal" }), { button: 0 });
    await waitFor(() => expect(within(table()).getByText(JERSEY("Charcoal"))).toBeInTheDocument());
    expect(cells(JERSEY("Charcoal"))).toEqual([JERSEY("Charcoal"), "0.28", "kg", "—", "No price", "—"]);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("No rate for Single jersey 180 gsm");
    expect(alert).toHaveTextContent("left out of the total");
    // 1.2 + 165 = 166.2; 166.2 / 2499 = 6.65% -> 6.7
    expect(fact("Materials total")).toBe("₹1.20");
    expect(fact("Cost per garment")).toBe("₹166.20");
    expect(fact("% of MRP")).toBe("6.7%");
  });

  it("switching back from Charcoal to Ember clears the warning", async () => {
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Charcoal" }), { button: 0 });
    await screen.findByRole("alert");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Ember" }), { button: 0 });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(fact("Cost per garment")).toBe("₹253.56");
  });
});

describe("Cost sheet (AC 1): colour picker only for colour-specific BOMs", () => {
  it("Flex Jogger (no colour lines) has no colour picker", async () => {
    await openCost("tp-flex-jogger-v1");
    await waitFor(() => expect(fact("Cost per garment")).not.toBeNull());
    expect(screen.queryByRole("tab", { name: "Sage" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Charcoal" })).toBeNull();
  });

  it("an empty BOM shows the empty text and costs only the CMT", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { bom: [] });
    await openCost();
    expect(await screen.findByText("No materials yet.")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Ember" })).toBeNull();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹165.00"));
    expect(fact("Materials total")).toBe("₹0.00");
  });
});

describe("Cost sheet (AC 1, AC 2): rate sources and missing rates", () => {
  it("an expired agreed price is still used as the latest price", async () => {
    await priceListRepo.create({ supplierId: "sup-shree", materialId: "mat-jer-charcoal", rate: 300, currency: "INR", validFrom: "2025-01-01", validTo: "2025-12-31" });
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Charcoal" }), { button: 0 });
    await waitFor(() => expect(cells(JERSEY("Charcoal"))[4]).toBe("Latest price"));
    expect(cells(JERSEY("Charcoal"))[3]).toBe("₹300.00");
    expect(screen.queryByRole("alert")).toBeNull();
    // 300 x 0.28 = 84 + 1.2 = 85.2
    expect(fact("Materials total")).toBe("₹85.20");
  });

  it("a material whose only price was removed shows 'No price', a warning, and drops out of the total", async () => {
    await priceListRepo.remove("pl-metro-lbl-care");
    await openCost();
    await waitFor(() => expect(cells(CARE)[4]).toBe("No price"));
    expect(cells(CARE)[5]).toBe("—");
    expect(screen.getByRole("alert")).toHaveTextContent("No rate for Printed care label");
    // 87.36 only
    expect(fact("Materials total")).toBe("₹87.36");
    expect(fact("Cost per garment")).toBe("₹252.36");
  });

  it("a USD price is converted at the newest USD rate (4.9 x 83.6 = 409.64)", async () => {
    await addTwill();
    await openCost();
    await waitFor(() => expect(cells(TWILL)[3]).toBe("₹409.64"));
    expect(cells(TWILL)[4]).toBe("Agreed price");
    // 409.64 x 1.5 = 614.46; 88.56 + 614.46 = 703.02
    expect(cells(TWILL)[5]).toBe("₹614.46");
    expect(fact("Materials total")).toBe("₹703.02");
  });

  it("a USD price with no USD exchange rate warns and is left out of the total", async () => {
    dropUsdFx();
    await addTwill();
    await openCost();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No FX for USD (Cotton twill 240 gsm)"));
    expect(cells(TWILL)[3]).toBe("—");
    expect(cells(TWILL)[5]).toBe("—");
    expect(fact("Materials total")).toBe("₹88.56");
  });

  it("each missing rate gets its own warning", async () => {
    dropUsdFx();
    await addTwill();
    await priceListRepo.remove("pl-metro-lbl-care");
    await openCost();
    await waitFor(() => expect(within(screen.getByRole("alert")).getAllByRole("listitem")).toHaveLength(2));
    expect(fact("Materials total")).toBe("₹87.36");
  });

  it("a price for a currency with no exchange rate at all (GBP) warns", async () => {
    await priceListRepo.update("pl-metro-lbl-care", { currency: "GBP" });
    await openCost();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No FX for GBP (Printed care label)"));
    expect(fact("Materials total")).toBe("₹87.36");
  });
});

describe("Cost sheet: paise and loading", () => {
  it("the visible line amounts add up to the shown materials total", async () => {
    await addTwill();
    await openCost();
    await waitFor(() => expect(fact("Materials total")).toBe("₹703.02"));
    const amounts = [JERSEY("Ember"), CARE, TWILL].map((m) => rupees(cells(m)[5]));
    expect(amounts).toEqual([87.36, 1.2, 614.46]);
    expect(Math.round(amounts.reduce((s, n) => s + n, 0) * 100) / 100).toBe(rupees(fact("Materials total")));
  });

  it("shows the loading text first and never a 'No FX' warning before the masters load", async () => {
    await addTwill();
    await techPackRepo.update("tp-pace-tee-v1", { currency: "USD", cmtRate: 2 });
    let falseWarning = false;
    const seen = new MutationObserver(() => {
      if (/No FX|No rate/.test(document.body.textContent ?? "")) falseWarning = true;
    });
    seen.observe(document.body, { childList: true, subtree: true, characterData: true });
    as(<TechPackDetail id="tp-pace-tee-v1" />);
    await screen.findByRole("heading", { level: 1 });
    openTab("Cost sheet");
    expect(screen.getByText("Working out the cost…")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(fact("Cut-make-trim")).toBe("USD 2 = ₹167.20"));
    seen.disconnect();
    expect(falseWarning).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Working out the cost…")).toBeNull();
  });
});

describe("Cost sheet (AC 1, AC 2): cut-make-trim currency", () => {
  it("CMT in USD shows the original currency and the rupee figure (2 x 83.6 = 167.2)", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { currency: "USD", cmtRate: 2 });
    await openCost();
    await waitFor(() => expect(fact("Cut-make-trim")).toBe("USD 2 = ₹167.20"));
    // 88.56 + 167.2 = 255.76
    expect(fact("Cost per garment")).toBe("₹255.76");
  });

  it("CMT in USD with no USD rate warns and is left out of the cost", async () => {
    dropUsdFx();
    await techPackRepo.update("tp-pace-tee-v1", { currency: "USD", cmtRate: 2 });
    await openCost();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No FX for USD (cut-make-trim)"));
    expect(fact("Cost per garment")).toBe("₹88.56");
  });
});

describe("Cost sheet (AC 1): gaps", () => {
  it("a cost above the target shows a positive gap with a plus sign", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { targetCost: 200 });
    await openCost();
    // 253.56 - 200 = 53.56
    await waitFor(() => expect(fact("Gap to target")).toBe("+₹53.56"));
    expect(fact("Gap to style cost")).toMatch(UNDER_566);
  });

  it("a cost exactly on target shows no sign", async () => {
    await techPackRepo.update("tp-pace-tee-v1", { targetCost: 253.56 });
    await openCost();
    await waitFor(() => expect(fact("Gap to target")).toBe("₹0.00"));
  });

  it("no target cost: no gap-to-target figure, the style-cost gap remains", async () => {
    const pack = await techPackRepo.get("tp-pace-tee-v1");
    const { targetCost: _drop, ...rest } = pack!;
    localStorage.setItem(
      "enzi:v1:tech-packs",
      JSON.stringify((await techPackRepo.list({ pageSize: 100 })).items.map((p) => (p.id === rest.id ? rest : p))),
    );
    await openCost();
    await waitFor(() => expect(fact("Gap to style cost")).toMatch(UNDER_566));
    expect(fact("Gap to target") ?? "").not.toMatch(/₹/);
  });
});

describe("Cost sheet (AC 1): date is local today (TZ Asia/Kolkata)", () => {
  const tz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "Asia/Kolkata";
  });
  afterAll(() => {
    process.env.TZ = tz;
  });
  afterEach(() => vi.useRealTimers());

  const addEmberPrices = async () => {
    await priceListRepo.create({ supplierId: "sup-shree", materialId: "mat-jer-ember", rate: 400, currency: "INR", validFrom: "2026-12-14" });
    await priceListRepo.create({ supplierId: "sup-shree", materialId: "mat-jer-ember", rate: 500, currency: "INR", validFrom: "2026-12-15" });
  };

  it("at 01:30 IST on 14 Dec (still 13 Dec in UTC) the price from the 14th applies and the one from the 15th is ignored", async () => {
    await addEmberPrices();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T20:00:00.000Z") });
    expect(new Date().getDate()).toBe(14); // TZ honoured
    await openCost();
    await waitFor(() => expect(cells(JERSEY("Ember"))[3]).toBe("₹400.00"));
  });

  it("at 23:30 IST on 13 Dec a price valid from tomorrow is ignored", async () => {
    await addEmberPrices();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T18:00:00.000Z") });
    expect(new Date().getDate()).toBe(13);
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    expect(cells(JERSEY("Ember"))[3]).toBe("₹312.00");
  });

  it("a material priced only from tomorrow (latest-price path) shows 'No price'", async () => {
    await priceListRepo.create({ supplierId: "sup-shree", materialId: "mat-jer-charcoal", rate: 300, currency: "INR", validFrom: "2026-12-14" });
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T18:00:00.000Z") });
    await openCost();
    await waitFor(() => expect(fact("Cost per garment")).toBe("₹253.56"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Charcoal" }), { button: 0 });
    await waitFor(() => expect(cells(JERSEY("Charcoal"))[4]).toBe("No price"));
  });
});

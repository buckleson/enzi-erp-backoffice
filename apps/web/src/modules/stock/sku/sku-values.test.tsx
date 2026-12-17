import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { styleRepo } from "../styles/data";
import { SkuDetail } from "./sku-detail";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/stock/sku/view",
}));

const LEGGING = "sku-form-legging-navy-s";
const LEGGING_CODE = "ENZ-SS27-FORM-LEGGING-NAVY-S";
const TEE = "sku-pace-tee-ember-s";

const open = (id: string) =>
  render(
    <AppProviders>
      <SkuDetail id={id} />
    </AppProviders>,
  );
const legging = async () => (await styleRepo.list({ pageSize: 10_000 })).items.find((s) => s.code === "form-legging")!;

beforeEach(() => {
  resetAll();
  localStorage.setItem(SESSION_KEY, "usr-sujith");
});

describe("SKU details", () => {
  it("lists the fields that apply to the department, Not set when empty", async () => {
    open(LEGGING);
    expect(await screen.findByRole("heading", { name: "Details" })).toBeInTheDocument();
    expect(screen.getByText("Weight in grams")).toBeInTheDocument();
    expect(screen.getByText("Inseam in cm")).toBeInTheDocument();
    expect(screen.getAllByText("Not set")).toHaveLength(2);
  });

  it("shows only Weight for a department without Inseam", async () => {
    open(TEE);
    expect(await screen.findByText("Weight in grams")).toBeInTheDocument();
    expect(screen.queryByText("Inseam in cm")).not.toBeInTheDocument();
  });

  it("saves numbers as numbers, drops empties, keeps other SKUs and logs one line", async () => {
    const before = await legging();
    await styleRepo.update(before.id, { skuAttributes: { other: { weightGrams: 5 }, [LEGGING]: { gone: "keep me", weightGrams: 100 } } });
    open(LEGGING);
    fireEvent.click(await screen.findByRole("button", { name: "Edit details" }));
    const weight = await screen.findByLabelText("Weight in grams");
    expect(weight).toHaveValue("100");
    fireEvent.change(weight, { target: { value: "210" } });
    fireEvent.change(screen.getByLabelText("Inseam in cm"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(async () => expect((await legging()).skuAttributes?.[LEGGING]).toEqual({ gone: "keep me", weightGrams: 210 }));
    expect((await legging()).skuAttributes?.other).toEqual({ weightGrams: 5 });
    expect(await screen.findByText("210")).toBeInTheDocument();
    const log = JSON.stringify(Object.entries(localStorage));
    expect(log.match(new RegExp(`Edited details of ${LEGGING_CODE}`, "g"))).toHaveLength(1);
  });

  it("blocks save on a non-number", async () => {
    open(LEGGING);
    fireEvent.click(await screen.findByRole("button", { name: "Edit details" }));
    fireEvent.change(await screen.findByLabelText("Weight in grams"), { target: { value: "heavy" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(await screen.findByText("Enter a number.")).toBeInTheDocument();
    expect((await legging()).skuAttributes?.[LEGGING]).toBeUndefined();
  });

  it("hides Edit details without style.manage", async () => {
    localStorage.setItem(SESSION_KEY, "usr-priya");
    open(LEGGING);
    await screen.findByText("Weight in grams");
    expect(screen.queryByRole("button", { name: "Edit details" })).not.toBeInTheDocument();
  });

  it("keeps the not-found state for an unknown SKU", async () => {
    open("sku-nope-x-s");
    expect(await screen.findByText("We could not find this SKU.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Details" })).not.toBeInTheDocument();
  });
});

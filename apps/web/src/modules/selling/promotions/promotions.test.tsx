import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { describePromotion, promotionStatus } from "./data";
import { PromotionForm } from "./promotion-form";
import { PromotionsList } from "./promotions-list";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/selling/promotions", useSearchParams: () => new URLSearchParams() }));

const as = (userId: string, ui: React.ReactElement) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(ui, { wrapper: AppProviders });
};

describe("promotion helpers", () => {
  const p = { startsOn: "2026-12-17", endsOn: "2027-01-17" };
  it("is scheduled, live, then ended, with both end days included", () => {
    expect(promotionStatus(p, "2026-12-16")).toBe("scheduled");
    expect(promotionStatus(p, "2026-12-17")).toBe("live");
    expect(promotionStatus(p, "2027-01-17")).toBe("live");
    expect(promotionStatus(p, "2027-01-18")).toBe("ended");
  });
  it("says what each kind gives", () => {
    const base = { id: "x", name: "x", styleCodes: [], startsOn: "a", endsOn: "b" };
    expect(describePromotion({ ...base, kind: "code", pct: 10, code: "ENZI10" })).toBe("10% off with code ENZI10");
    expect(describePromotion({ ...base, kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["tee"] })).toBe("Buy 2 get 1 free on tee");
    expect(describePromotion({ ...base, kind: "member", pct: 15, birthday: true })).toBe("15% off for members in their birthday month");
  });
});

describe("PromotionsList", () => {
  beforeEach(() => {
    localStorage.clear();
    push.mockClear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 10, 10, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("lists the seeded promotions with status, and the chips filter them", async () => {
    as("usr-sujith", <PromotionsList />);
    expect(await screen.findByText("10% off with code ENZI10")).toBeInTheDocument();
    expect(screen.getByText("Buy 2 get 1 free on Pace Tee")).toBeInTheDocument();
    expect(screen.getByText("15% off for members in their birthday month")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a promotion" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Scheduled" }));
    expect(screen.getByText("Shift hoodie price drop")).toBeInTheDocument();
    expect(screen.queryByText("ENZI10 welcome code")).not.toBeInTheDocument();
  });

  it("gives others the list without add or edit links", async () => {
    as("usr-aditi", <PromotionsList />);
    expect(await screen.findByText("ENZI10 welcome code")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a promotion" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "ENZI10 welcome code" })).not.toBeInTheDocument();
  });
});

describe("PromotionForm", () => {
  beforeEach(() => {
    localStorage.clear();
    push.mockClear();
  });

  it("is read-only for anyone but the founder", async () => {
    as("usr-aditi", <PromotionForm />);
    expect(await screen.findByText("You can view this but not change it.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("asks for a code on a code offer and a percent from 1 to 100", async () => {
    as("usr-sujith", <PromotionForm />);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Test" } });
    fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "150" } });
    fireEvent.change(screen.getByLabelText("Ends on"), { target: { value: "2099-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save promotion" }));
    expect(await screen.findByText("Enter a percent from 1 to 100.")).toBeInTheDocument();
    expect(screen.getByText("A code offer needs a code")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("saves a valid code offer and returns to the list", async () => {
    as("usr-sujith", <PromotionForm />);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Spring" } });
    fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "SPRING5" } });
    fireEvent.change(screen.getByLabelText("Ends on"), { target: { value: "2099-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save promotion" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/selling/promotions"));
  });
});

describe("PromotionForm duplicate code before the list loads", () => {
  it("still refuses a clashing code, reading the stored rows at save time", async () => {
    localStorage.clear();
    push.mockClear();
    as("usr-sujith", <PromotionForm />);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Clash" } });
    fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: " enzi10 " } });
    fireEvent.change(screen.getByLabelText("Starts on"), { target: { value: "2026-12-05" } });
    fireEvent.change(screen.getByLabelText("Ends on"), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save promotion" }));
    expect(await screen.findByText("Code enzi10 is already used by ENZI10 welcome code on those dates.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

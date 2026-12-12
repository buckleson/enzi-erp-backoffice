import { fireEvent, render, screen, within } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";
import { poRepo } from "@/src/modules/buying/purchase-orders/data";

import { NeedsAttention } from "./needs-attention";
import { TodayScreen } from "./today";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const lateReason = { reason: "material-delay" as const, note: "Dye lot stuck", at: "2026-12-14T09:00:00.000Z", by: "Aditi" };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 14, 10, 0));
});
afterEach(() => vi.useRealTimers());

describe("attention detail line", () => {
  it("Needs attention shows the late reason under a late PO; an item without detail gets no extra line", async () => {
    await poRepo.update("po-in-000211", { late: lateReason });
    render(<NeedsAttention />, { wrapper: AppProviders });
    expect(await screen.findByText(/Late: Material delay \(Dye lot stuck\)/)).toBeInTheDocument();
    const plain = screen.getAllByRole("link").find((l) => /ENZ-100230/.test(l.textContent ?? ""))!;
    expect(plain.querySelectorAll("span.block")).toHaveLength(1);
  });

  it("Today shows the late reason on the late PO card", async () => {
    await poRepo.update("po-in-000211", { late: lateReason });
    localStorage.setItem(SESSION_KEY, "usr-aditi");
    render(<TodayScreen />, { wrapper: AppProviders });
    await screen.findByLabelText("Needs you now");
    for (let n = 0; n < 12 && !/Late: Material delay/.test(screen.getByLabelText("Needs you now").textContent ?? ""); n++) {
      fireEvent.click(within(screen.getByLabelText("Needs you now")).getByRole("button", { name: "Later today" }));
      await screen.findByLabelText("Needs you now");
    }
    expect(screen.getByLabelText("Needs you now")).toHaveTextContent("Late: Material delay (Dye lot stuck)");
  });
});

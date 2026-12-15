import { render, screen } from "@testing-library/react";

import { AppProviders } from "@/src/data/providers";
import { SESSION_KEY } from "@/src/data/session";

import { JournalList } from "../journals/list";
import { LiabilitiesReport } from "./liabilities";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const as = (ui: React.ReactElement) => {
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, "usr-farah");
  return render(ui, { wrapper: AppProviders });
};

describe("liabilities and export", () => {
  it("shows the store credit and points checks for the India book and the export buttons", async () => {
    as(<LiabilitiesReport />);
    const card = await screen.findByLabelText("Liabilities IN");
    expect(card).toHaveTextContent("Store credit (2400)");
    expect(card).toHaveTextContent("Points (2410)");
    expect(card).toHaveTextContent("Points expiring: within 30 days");
    expect(card).toHaveTextContent("Export for the accounting package");
    expect(screen.getByLabelText("Liabilities SG")).toHaveTextContent("No customer records");
  });
  it("journals list says how long entries are kept", async () => {
    as(<JournalList />);
    expect(await screen.findByText(/Kept 8 years.*posted entries cannot be edited or deleted/)).toBeInTheDocument();
  });
});

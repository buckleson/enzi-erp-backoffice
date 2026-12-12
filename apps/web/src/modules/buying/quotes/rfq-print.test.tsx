import { render, screen } from "@testing-library/react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { RfqPrint } from "./rfq-print";

beforeEach(() => resetAll());

describe("RfqPrint", () => {
  it.each(["rfq-002", "rfq-003"])("renders %s with its lines and due date but no prices", async (id) => {
    render(<AppProviders><RfqPrint id={id} /></AppProviders>);
    expect(await screen.findByRole("heading", { name: "Request for quotation" })).toBeInTheDocument();
    expect(screen.getByText(/Please answer by/)).toBeInTheDocument();
    expect(screen.queryByText(/₹|undefined/)).not.toBeInTheDocument();
  });
  it("says so when the request is missing", async () => {
    render(<AppProviders><RfqPrint id="nope" /></AppProviders>);
    expect(await screen.findByText("We can't find that quote request.")).toBeInTheDocument();
  });
});

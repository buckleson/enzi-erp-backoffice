import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAs } from "@/src/modules/buying/purchase-orders/test-utils";
import { customerRepo } from "./data";
import { CustomerDetail } from "./customer-detail";
import { CustomerList } from "./customer-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
});
const clock = (d: Date) => vi.useFakeTimers({ toFake: ["Date"], now: d });
beforeEach(() => {
  localStorage.clear();
  clock(new Date(2026, 11, 11, 12));
});
afterEach(() => vi.useRealTimers());

const MEMBER = "cus-004";

describe("Birthday on the customer detail", () => {
  it("saves a birthday, shows it and the badge in that month, and refuses 31 Apr", async () => {
    renderAs(<CustomerDetail id={MEMBER} />);
    await screen.findByRole("heading", { name: /./, level: 1 });
    fireEvent.change(await screen.findByLabelText("Birthday day"), { target: { value: "31" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "April" }));
    fireEvent.click(screen.getByRole("button", { name: "Save birthday" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That day does not exist in that month.");
    expect((await customerRepo.get(MEMBER))?.member?.birthday).not.toBe("04-31");
    fireEvent.change(screen.getByLabelText("Birthday day"), { target: { value: "20" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "December" }));
    fireEvent.click(screen.getByRole("button", { name: "Save birthday" }));
    await waitFor(async () => expect((await customerRepo.get(MEMBER))?.member?.birthday).toBe("12-20"));
    expect(await screen.findByText("Birthday offer active")).toBeInTheDocument();
    expect(screen.getByText("20 December")).toBeInTheDocument();
  });
  it("has no badge outside the birthday month, and the 1st at 00:30 counts", async () => {
    await customerRepo.update(MEMBER, { member: { ...(await customerRepo.get(MEMBER))!.member!, birthday: "01-15" } });
    const a = renderAs(<CustomerDetail id={MEMBER} />);
    await screen.findByText("15 January");
    expect(screen.queryByText("Birthday offer active")).not.toBeInTheDocument();
    a.unmount();
    vi.useRealTimers();
    clock(new Date(2027, 0, 1, 0, 30));
    renderAs(<CustomerDetail id={MEMBER} />);
    expect(await screen.findByText("Birthday offer active")).toBeInTheDocument();
  });
  it("29 Feb is accepted", async () => {
    renderAs(<CustomerDetail id={MEMBER} />);
    fireEvent.change(await screen.findByLabelText("Birthday day"), { target: { value: "29" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "February" }));
    fireEvent.click(screen.getByRole("button", { name: "Save birthday" }));
    await waitFor(async () => expect((await customerRepo.get(MEMBER))?.member?.birthday).toBe("02-29"));
  });
  it("a guest has no birthday field, and the auditor cannot edit", async () => {
    const guest = (await customerRepo.list({ pageSize: 1000 })).items.find((c) => !c.member)!;
    const a = renderAs(<CustomerDetail id={guest.id} />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByLabelText("Birthday day")).not.toBeInTheDocument();
    a.unmount();
    renderAs(<CustomerDetail id={MEMBER} />, "usr-anil");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "Save birthday" })).not.toBeInTheDocument();
  });
});

describe("Birthday when enrolling", () => {
  it("is optional, and a bad date is refused before enrolling", async () => {
    renderAs(<CustomerList />);
    fireEvent.click(await screen.findByRole("button", { name: "Enrol a member" }));
    const d = await screen.findByRole("dialog");
    fireEvent.change(within(d).getByLabelText("Mobile number"), { target: { value: "9876543299" } });
    fireEvent.click(within(d).getByRole("button", { name: "Send code" }));
    fireEvent.change(await within(d).findByLabelText("Code"), { target: { value: "246810" } });
    fireEvent.change(within(d).getByLabelText("Birthday day"), { target: { value: "31" } });
    fireEvent.keyDown(within(d).getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "April" }));
    fireEvent.click(within(d).getByRole("button", { name: "Enrol" }));
    expect(await within(d).findByRole("alert")).toHaveTextContent("That day does not exist in that month.");
    fireEvent.change(within(d).getByLabelText("Birthday day"), { target: { value: "" } });
    fireEvent.keyDown(within(d).getByRole("combobox", { name: "Birthday month" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Not given" }));
    fireEvent.click(within(d).getByRole("button", { name: "Enrol" }));
    await waitFor(async () => expect((await customerRepo.list({ pageSize: 1000 })).items.find((c) => c.phone === "+919876543299")?.member).toBeDefined());
    expect((await customerRepo.list({ pageSize: 1000 })).items.find((c) => c.phone === "+919876543299")?.member?.birthday).toBeUndefined();
  });
});

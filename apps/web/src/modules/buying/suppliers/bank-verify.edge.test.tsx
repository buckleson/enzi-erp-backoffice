// S6.15 edges (ADR-058 + addendum 1, BR-E1-06): supplier bank verification by a second person, SWIFT field, change stamps.
import { localToday } from "@enzi/domain/dates";
import { ACTIONS } from "@enzi/domain/access";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { activityRepo } from "@/src/data/activity";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import users from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";
import { USERS_KEY, readUsers } from "@/src/data/users";
import { formatDay } from "../contracts/format";
import { supplierRepo } from "./data";
import { SupplierDetail } from "./supplier-detail";
import { SupplierForm } from "./supplier-form";

const push = vi.fn();
const toast = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: (m: string) => toast(m) }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

beforeAll(() => {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
});

const Strict = ({ children }: { children: ReactNode }) => <AppProviders strictSession>{children}</AppProviders>;
const ui = (node: ReactNode, userId = "usr-sujith", strict = false) => {
  localStorage.setItem(SESSION_KEY, userId);
  return render(node, { wrapper: strict ? Strict : AppProviders });
};

beforeEach(() => {
  resetAll();
  localStorage.clear();
  push.mockClear();
  toast.mockClear();
});
afterEach(() => vi.restoreAllMocks());

const VERIFY = { name: "Verify bank details" };
const VERIFIERS = ACTIONS.find((a) => a.key === "bank.verify")!.roles as readonly string[];
const panel = async () => (await screen.findByRole("heading", { name: "Address, tax and bank" })).closest("[data-slot='detail-panel']") as HTMLElement;
const verifiedLogs = async (id: string) =>
  (await activityRepo.list({ filters: { recordType: "supplier", recordId: id }, pageSize: 10_000 })).items.filter((a) => a.text === "Verified the bank details");
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save supplier" }));
const saved = (id: string) => waitFor(() => expect(push).toHaveBeenCalledWith(`/buying/suppliers/view?id=${id}`));

describe("detail: verification chip", () => {
  it("a verified bank shows 'Verified by <name> on <date>' and no button", async () => {
    ui(<SupplierDetail id="sup-shree" />);
    const p = await panel();
    expect(p).toHaveTextContent(`Verified by Farah Khan on ${formatDay("2026-11-11")}`);
    expect(within(p).queryByText("Not verified")).not.toBeInTheDocument();
    expect(within(p).queryByRole("button", VERIFY)).not.toBeInTheDocument();
  });

  it("an unverified bank shows an amber 'Not verified' pill", async () => {
    ui(<SupplierDetail id="sup-metro" />);
    const pill = within(await panel()).getByText("Not verified");
    expect(pill).toHaveAttribute("data-slot", "status-pill");
    expect(pill.className).toContain("bg-status-amber");
  });

  it("a verifier id that is not a user shows the id, and a missing date shows no 'on'", async () => {
    await supplierRepo.update("sup-shree", { bank: { accountName: "Shree", accountNo: "1234", ifsc: "HDFC0001234", verifiedBy: "usr-gone" } });
    ui(<SupplierDetail id="sup-shree" />);
    const p = await panel();
    expect(p).toHaveTextContent("Verified by usr-gone");
    expect(p.textContent).not.toMatch(/Verified by usr-gone on/);
    expect(p.textContent).not.toContain("undefined");
  });

  it("a legacy IFSC-only bank with no stamps shows Not verified", async () => {
    await supplierRepo.update("sup-shree", { bank: { accountName: "Shree", accountNo: "1234", ifsc: "HDFC0001234" } });
    ui(<SupplierDetail id="sup-shree" />);
    expect(within(await panel()).getByText("Not verified")).toBeInTheDocument();
  });
});

describe("Verify button: every role", () => {
  it.each(users.map((u) => [u.id, u.role] as const))("%s (%s) sees the button only if finance or founder", async (id, role) => {
    ui(<SupplierDetail id="sup-metro" />, id, true);
    await panel();
    if (VERIFIERS.includes(role)) expect(screen.getByRole("button", VERIFY)).toBeInTheDocument();
    else expect(screen.queryByRole("button", VERIFY)).not.toBeInTheDocument();
  });

  it("the roles are exactly finance and founder", () => expect([...VERIFIERS].sort()).toEqual(["finance", "founder"]));

  it.each(["usr-sujith", "usr-farah"])("a switched-off %s gets no button", async (id) => {
    localStorage.setItem(USERS_KEY, JSON.stringify(readUsers().map((u) => (u.id === id ? { ...u, status: "inactive" } : u))));
    ui(<SupplierDetail id="sup-metro" />, id, true);
    await panel();
    expect(screen.getByText("Not verified")).toBeInTheDocument();
    expect(screen.queryByRole("button", VERIFY)).not.toBeInTheDocument();
  });
});

describe("Verify action", () => {
  it("Farah changed sup-metro, so Farah is refused and nothing is stamped", async () => {
    ui(<SupplierDetail id="sup-metro" />, "usr-farah");
    fireEvent.click(await screen.findByRole("button", VERIFY));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("A different person must verify these bank details, because you changed them."));
    const b = (await supplierRepo.get("sup-metro"))?.bank;
    expect(b?.verifiedBy).toBeUndefined();
    expect(b?.verifiedAt).toBeUndefined();
    expect(await verifiedLogs("sup-metro")).toHaveLength(0);
    expect(screen.getByText("Not verified")).toBeInTheDocument();
  });

  it("Sujith verifies sup-metro: stamps, logs once, and the chip flips", async () => {
    ui(<SupplierDetail id="sup-metro" />, "usr-sujith");
    fireEvent.click(await screen.findByRole("button", VERIFY));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The bank details are verified."));
    const b = (await supplierRepo.get("sup-metro"))?.bank;
    expect(b).toMatchObject({ verifiedBy: "usr-sujith", verifiedAt: localToday(), changedBy: "usr-farah", changedAt: "2026-12-10", ifsc: "SBIN0000456" });
    expect(await verifiedLogs("sup-metro")).toHaveLength(1);
    const p = await panel();
    await waitFor(() => expect(p).toHaveTextContent(`Verified by Sujith on ${formatDay(localToday())}`));
    expect(within(p).queryByText("Not verified")).not.toBeInTheDocument();
    expect(within(p).queryByRole("button", VERIFY)).not.toBeInTheDocument();
  });

  it("a bank with no changedBy (legacy) can be verified by finance", async () => {
    await supplierRepo.update("sup-shree", { bank: { accountName: "Shree", accountNo: "1234", ifsc: "HDFC0001234" } });
    ui(<SupplierDetail id="sup-shree" />, "usr-farah");
    fireEvent.click(await screen.findByRole("button", VERIFY));
    await waitFor(async () => expect((await supplierRepo.get("sup-shree"))?.bank?.verifiedBy).toBe("usr-farah"));
  });

  it("a double click verifies once", async () => {
    const spy = vi.spyOn(supplierRepo, "update");
    ui(<SupplierDetail id="sup-metro" />, "usr-sujith");
    const btn = await screen.findByRole("button", VERIFY);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The bank details are verified."));
    await act(async () => {});
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await verifiedLogs("sup-metro")).toHaveLength(1);
  });

  it("two tabs verifying at the same time write once", async () => {
    const spy = vi.spyOn(supplierRepo, "update");
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    render(<AppProviders><SupplierDetail id="sup-metro" /></AppProviders>);
    render(<AppProviders><SupplierDetail id="sup-metro" /></AppProviders>);
    await waitFor(() => expect(screen.getAllByRole("button", VERIFY)).toHaveLength(2));
    const [a, b] = screen.getAllByRole("button", VERIFY);
    fireEvent.click(a);
    fireEvent.click(b);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await verifiedLogs("sup-metro")).toHaveLength(1);
  });
});

describe("form: SWIFT and change stamps", () => {
  it("has a SWIFT code field filled from the stored bank", async () => {
    ui(<SupplierForm id="sup-valbiella" />, "usr-aditi");
    expect(await screen.findByLabelText("SWIFT code")).toHaveValue("BCITITMM");
    expect(screen.getByLabelText("IFSC")).toHaveValue("");
  });

  it("editing only the supplier name keeps verification and the old change stamp", async () => {
    ui(<SupplierForm id="sup-shree" />, "usr-aditi");
    await screen.findByDisplayValue("Shree Textiles Surat");
    fill("Supplier name", "Shree Textiles");
    save();
    await saved("sup-shree");
    expect((await supplierRepo.get("sup-shree"))?.bank).toEqual({
      accountName: "Shree Textiles Surat Pvt Ltd",
      accountNo: "50200012345678",
      ifsc: "HDFC0001234",
      changedBy: "usr-aditi",
      changedAt: "2026-11-03",
      verifiedBy: "usr-farah",
      verifiedAt: "2026-11-11",
    });
  });

  it("re-typing the IFSC in lower case with spaces is not a change", async () => {
    ui(<SupplierForm id="sup-shree" />, "usr-sujith");
    await screen.findByDisplayValue("Shree Textiles Surat");
    fill("IFSC", " hdfc0001234 ");
    save();
    await saved("sup-shree");
    expect((await supplierRepo.get("sup-shree"))?.bank).toMatchObject({ verifiedBy: "usr-farah", changedBy: "usr-aditi" });
  });

  it.each([
    ["Bank account number", "50200099999999"],
    ["Bank account name", "Shree Textiles Pvt Ltd"],
    ["IFSC", "HDFC0009999"],
    ["SWIFT code", "HDFCINBB"],
  ])("changing %s clears verification and stamps the editor", async (label, value) => {
    ui(<SupplierForm id="sup-shree" />, "usr-sujith");
    await screen.findByDisplayValue("Shree Textiles Surat");
    fill(label, value);
    save();
    await saved("sup-shree");
    const b = (await supplierRepo.get("sup-shree"))?.bank;
    expect(b).toMatchObject({ changedBy: "usr-sujith", changedAt: localToday() });
    expect(b?.verifiedBy).toBeUndefined();
    expect(b?.verifiedAt).toBeUndefined();
  });

  it("removing the SWIFT while adding an IFSC is a change", async () => {
    ui(<SupplierForm id="sup-valbiella" />, "usr-sujith");
    await screen.findByDisplayValue("BCITITMM");
    fill("SWIFT code", "");
    fill("IFSC", "HDFC0001234");
    save();
    await saved("sup-valbiella");
    const b = (await supplierRepo.get("sup-valbiella"))?.bank;
    expect(b?.swift).toBeUndefined();
    expect(b).toMatchObject({ ifsc: "HDFC0001234", changedBy: "usr-sujith" });
    expect(b?.verifiedBy).toBeUndefined();
  });

  it("the person who changed the account number cannot then verify it", async () => {
    const f = ui(<SupplierForm id="sup-shree" />, "usr-sujith");
    await screen.findByDisplayValue("Shree Textiles Surat");
    fill("Bank account number", "50200099999999");
    save();
    await saved("sup-shree");
    f.unmount();
    ui(<SupplierDetail id="sup-shree" />, "usr-sujith");
    fireEvent.click(await screen.findByRole("button", VERIFY));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("A different person must verify these bank details, because you changed them."));
    expect((await supplierRepo.get("sup-shree"))?.bank?.verifiedBy).toBeUndefined();
  });

  it("neither IFSC nor SWIFT is refused on the IFSC field", async () => {
    ui(<SupplierForm id="sup-valbiella" />, "usr-sujith");
    await screen.findByDisplayValue("BCITITMM");
    fill("SWIFT code", "  ");
    save();
    await waitFor(() => expect(screen.getByLabelText("IFSC")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Enter an IFSC or a SWIFT code")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("an invalid SWIFT is refused on the SWIFT field", async () => {
    ui(<SupplierForm id="sup-valbiella" />, "usr-sujith");
    await screen.findByDisplayValue("BCITITMM");
    fill("SWIFT code", "BCITITMMX");
    save();
    await waitFor(() => expect(screen.getByLabelText("SWIFT code")).toHaveAttribute("aria-invalid", "true"));
    expect(push).not.toHaveBeenCalled();
  });

  it("a new foreign supplier with a SWIFT bank gets changedBy/At and no verification", async () => {
    ui(<SupplierForm />, "usr-aditi");
    await screen.findByRole("button", { name: "Save supplier" });
    fill("Supplier name", "Milano Tessuti");
    fill("Country", "Italy");
    fill("Payment terms", "Net 60");
    fill("Bank account name", "Milano Tessuti Srl");
    fill("Bank account number", "IT60X0542811101000000123456");
    fill("SWIFT code", " bcititmm ");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/buying\/suppliers\/view\?id=.+/)));
    const id = String(push.mock.calls[0][0]).split("id=").pop()!;
    const b = (await supplierRepo.get(id))?.bank;
    expect(b).toEqual({ accountName: "Milano Tessuti Srl", accountNo: "IT60X0542811101000000123456", swift: "BCITITMM", changedBy: "usr-aditi", changedAt: localToday() });
  });

  it("a new supplier with no bank stays without a bank", async () => {
    ui(<SupplierForm />, "usr-aditi");
    await screen.findByRole("button", { name: "Save supplier" });
    fill("Supplier name", "No Bank Mill");
    fill("Country", "India");
    fill("Payment terms", "Net 30");
    save();
    await waitFor(() => expect(push).toHaveBeenCalled());
    const id = String(push.mock.calls[0][0]).split("id=").pop()!;
    expect((await supplierRepo.get(id))?.bank).toBeUndefined();
  });
});

describe("dates are local (Asia/Kolkata, just after midnight)", () => {
  const tz = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = "Asia/Kolkata";
    vi.useFakeTimers({ toFake: ["Date"] });
    // 18:45 UTC on 14 Dec = 00:15 IST on 15 Dec.
    vi.setSystemTime(new Date("2026-12-14T18:45:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  it("control: the local day is 15 Dec", () => expect(localToday()).toBe("2026-12-15"));

  it("verifying stamps the local day, not the UTC day", async () => {
    ui(<SupplierDetail id="sup-metro" />, "usr-sujith");
    fireEvent.click(await screen.findByRole("button", VERIFY));
    await waitFor(async () => expect((await supplierRepo.get("sup-metro"))?.bank?.verifiedAt).toBe("2026-12-15"));
  });

  it("changing the account number stamps the local day", async () => {
    ui(<SupplierForm id="sup-shree" />, "usr-sujith");
    await screen.findByDisplayValue("Shree Textiles Surat");
    fill("Bank account number", "50200099999999");
    save();
    await saved("sup-shree");
    expect((await supplierRepo.get("sup-shree"))?.bank?.changedAt).toBe("2026-12-15");
  });
});

// S-G.4b edge cases: "Late penalty % per week" and "Cap %" on the contract form and detail.
import { configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { resetAll } from "@/src/data/local-store";
import { AppProviders } from "@/src/data/providers";
import { contractRepo } from "./data";
import { ContractDetail } from "./contract-detail";
import { ContractForm } from "./contract-form";

const push = vi.fn();
const toast = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast: (m: string) => toast(m) }));

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

const wrapper = ({ children }: { children: ReactNode }) => <AppProviders>{children}</AppProviders>;
const ui = (node: ReactNode) => render(node, { wrapper });
const CT = "ct-shree-jersey";
const ERR = "Enter a number from 0 to 100, with at most one decimal";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T09:00:00Z") });
  resetAll();
  push.mockClear();
  toast.mockClear();
});
afterEach(() => vi.useRealTimers());

async function submit(pct: string, cap: string) {
  ui(<ContractForm id={CT} />);
  fireEvent.change(await screen.findByLabelText("Late penalty % per week"), { target: { value: pct } });
  fireEvent.change(screen.getByLabelText("Cap %"), { target: { value: cap } });
  fireEvent.click(screen.getByRole("button", { name: "Save contract" }));
}

describe("Contract form: penalty fields accept", () => {
  it.each([
    ["0", "0", 0, 0],
    ["100", "100", 100, 100],
    ["12.3", "99.9", 12.3, 99.9],
    [" 2 ", "", 2, undefined],
  ])("pct %j cap %j", async (pct, cap, wantPct, wantCap) => {
    await submit(pct, cap);
    await waitFor(() => expect(push).toHaveBeenCalled());
    const c = (await contractRepo.get(CT))!;
    expect(c.latePenaltyPctPerWeek).toBe(wantPct);
    expect(c.latePenaltyCapPct).toBe(wantCap);
  });

  it("both blank saves neither (old contract stays without terms)", async () => {
    await submit("", "");
    await waitFor(() => expect(push).toHaveBeenCalled());
    const c = (await contractRepo.get(CT))!;
    expect(c.latePenaltyPctPerWeek).toBeUndefined();
    expect(c.latePenaltyCapPct).toBeUndefined();
  });

  it("clearing existing terms removes them", async () => {
    await contractRepo.update(CT, { latePenaltyPctPerWeek: 2, latePenaltyCapPct: 5 });
    ui(<ContractForm id={CT} />);
    expect(await screen.findByLabelText("Late penalty % per week")).toHaveValue("2");
    expect(screen.getByLabelText("Cap %")).toHaveValue("5");
    fireEvent.change(screen.getByLabelText("Late penalty % per week"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Cap %"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save contract" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const c = (await contractRepo.get(CT))!;
    expect(c.latePenaltyPctPerWeek).toBeUndefined();
    expect(c.latePenaltyCapPct).toBeUndefined();
  });
});

describe("Contract form: penalty fields refuse", () => {
  it.each([
    ["100.5", ""],
    ["12.34", ""],
    ["-1", ""],
    ["abc", ""],
    ["", "100.1"],
    ["", "-0.5"],
    ["", "1e1"],
  ])("pct %j cap %j", async (pct, cap) => {
    await submit(pct, cap);
    expect(await screen.findByText(ERR)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    const c = (await contractRepo.get(CT))!;
    expect(c.latePenaltyPctPerWeek).toBeUndefined();
    expect(c.latePenaltyCapPct).toBeUndefined();
  });
});

describe("Contract detail: penalty rows", () => {
  it("pct 0 is shown as set (0% per week) with No cap", async () => {
    await contractRepo.update(CT, { latePenaltyPctPerWeek: 0 });
    ui(<ContractDetail id={CT} />);
    expect(await screen.findByText("0% per week")).toBeInTheDocument();
    expect(screen.getByText("No cap")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  it("cap alone (no pct) shows no penalty rows", async () => {
    await contractRepo.update(CT, { latePenaltyCapPct: 10 });
    ui(<ContractDetail id={CT} />);
    await screen.findByText("Jersey and rib rate agreement");
    expect(screen.queryByText("Late penalty")).toBeNull();
    expect(screen.queryByText("Penalty cap")).toBeNull();
  });

  it("decimals show as entered", async () => {
    await contractRepo.update(CT, { latePenaltyPctPerWeek: 1.5, latePenaltyCapPct: 7.5 });
    ui(<ContractDetail id={CT} />);
    expect(await screen.findByText("1.5% per week")).toBeInTheDocument();
    expect(screen.getByText("7.5%")).toBeInTheDocument();
  });

  it("every seed contract parses; only ct-kavya-cmt carries penalty fields", async () => {
    const all = (await contractRepo.list({ pageSize: 500 })).items;
    expect(all).toHaveLength(7);
    for (const c of all) {
      if (c.id === "ct-kavya-cmt") {
        expect(c.latePenaltyPctPerWeek).toBe(0.5);
        expect(c.latePenaltyCapPct).toBe(5);
      } else {
        expect(c.latePenaltyPctPerWeek).toBeUndefined();
        expect(c.latePenaltyCapPct).toBeUndefined();
      }
    }
  });
});

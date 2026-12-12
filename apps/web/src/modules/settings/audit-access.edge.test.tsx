// S-G.1 edges: the Audit trail card on Settings, and the three new rows on Roles and permissions.
import { ACTIONS, ROLES, can } from "@enzi/domain/access";
import { USER_ROLES } from "@enzi/domain";
import { render, screen, within } from "@testing-library/react";

import SettingsPage from "@/app/(console)/settings/page";
import { AppProviders } from "@/src/data/providers";
import seed from "@/src/data/seed/users.json";
import { SESSION_KEY } from "@/src/data/session";

import { RolesPage } from "./roles-page";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@enzi/ui", async (orig) => ({ ...(await orig<typeof import("@enzi/ui")>()), toast }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

beforeEach(() => localStorage.clear());

const settingsAs = (role: string) => {
  localStorage.setItem(SESSION_KEY, seed.find((u) => u.role === role)!.id);
  return render(<SettingsPage />, { wrapper: AppProviders });
};
const auditLink = () => screen.queryByRole("link", { name: "Audit trail" });

describe("the Audit trail card on Settings", () => {
  it.each(USER_ROLES.map((r) => [r, r === "founder" || r === "auditor"] as const))("%s → card shown: %s", (role, shown) => {
    settingsAs(role);
    expect(auditLink() !== null).toBe(shown);
    expect(auditLink() !== null).toBe(can({ role, status: "active" }, "audit.view"));
  });

  it.each(["founder", "auditor"])("for %s the card links to /settings/audit, as a level-2 heading, once", (role) => {
    settingsAs(role);
    expect(screen.getAllByRole("link", { name: "Audit trail" })).toHaveLength(1);
    expect(auditLink()).toHaveAttribute("href", "/settings/audit");
    expect(screen.getByRole("heading", { level: 2, name: "Audit trail" })).toBeInTheDocument();
    expect(screen.getByText("Who changed what, and when.")).toBeInTheDocument();
  });

  it("a role without audit.view still gets the other Settings cards (only the audit card is gated)", () => {
    settingsAs("store");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/settings/users");
    expect(screen.getByRole("link", { name: "Roles and permissions" })).toHaveAttribute("href", "/settings/roles");
    expect(screen.queryByText("Who changed what, and when.")).not.toBeInTheDocument();
  });
});

describe("Roles and permissions lists the three new actions", () => {
  const rowFor = (key: string) => {
    const label = ACTIONS.find((a) => a.key === key)!.label;
    const rows = Array.from(screen.getByRole("table").querySelectorAll("tbody tr")).filter(
      (tr) => tr.querySelector('th[scope="row"] span')?.textContent === label,
    );
    expect(rows, key).toHaveLength(1);
    return rows[0] as HTMLTableRowElement;
  };

  it.each([
    ["promotion.manage", ["founder"]],
    ["case.manage", ["founder", "support"]],
    ["audit.view", ["founder", "auditor"]],
  ] as const)("%s row ticks exactly %j", (key, ticked) => {
    render(<RolesPage />);
    const cells = Array.from(rowFor(key).querySelectorAll("td"));
    expect(cells).toHaveLength(ROLES.length);
    ROLES.forEach((r, i) => {
      const has = within(cells[i]! as HTMLElement).queryByLabelText(`${r.label} can`) !== null;
      expect(has, `${key} × ${r.id}`).toBe((ticked as readonly string[]).includes(r.id));
    });
  });

  it("the store column has no tick on any of the three", () => {
    render(<RolesPage />);
    const storeCol = ROLES.findIndex((r) => r.id === "store");
    const storeLabel = ROLES[storeCol]!.label;
    for (const key of ["promotion.manage", "case.manage", "audit.view"]) {
      const cell = rowFor(key).querySelectorAll("td")[storeCol]! as HTMLElement;
      expect(within(cell).queryByLabelText(`${storeLabel} can`), key).toBeNull();
    }
  });
});

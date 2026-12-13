import ins from "@/src/data/seed/making/inspections.json";
import po from "@/src/data/seed/making/production-orders.json";
import tp from "@/src/data/seed/making/tech-packs.json";
import { makingItems } from "./making-items";

const users = [
  { id: "usr-f", role: "founder", name: "F" },
  { id: "usr-s", role: "sourcing", name: "S" },
  { id: "usr-q", role: "qc", name: "Q" },
] as never;
const data = { pos: [], users, techPacks: tp, productionOrders: po, inspections: ins, locationName: (id: string) => (id === "loc-shree" ? "Shree Textiles" : id) } as never;

describe("makingItems", () => {
  const items = makingItems(data, "2026-12-13");
  it("produces one of each kind from the seed", () => {
    for (const k of ["techpack-awaiting", "production-late", "inspection-due", "reinspection-needed"]) expect(items.some((i) => i.kind === k)).toBe(true);
  });
  it("shows the place name, not its id", () => {
    expect(items.find((i) => i.ref === "INS-000007")?.detail).toBe("Mill · Shree Textiles");
  });
  it("re-inspection is critical and goes to qc", () => {
    const r = items.find((i) => i.kind === "reinspection-needed");
    expect(r?.severity).toBe("critical");
    expect(r?.ownerId).toBe("usr-q");
  });
});

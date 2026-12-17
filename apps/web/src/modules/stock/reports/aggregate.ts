import { localToday } from "@enzi/domain/dates";
import { levelPath, type HierarchyTree, type LevelKind } from "@enzi/domain/product/hierarchy";
import { skusOf, type Sku, type Style } from "@enzi/domain/product/style";
import { balances, isMaterialSku, onHand, type Movement, type MovementKind, type StockState } from "@enzi/domain/stock/ledger";
import type { StockLevel } from "@enzi/domain/stock/levels";
import { totalMissing, type Transfer } from "@enzi/domain/stock/transfer";

/** The local calendar day of a timestamp. */
export const dateOf = (iso: string) => localToday(new Date(iso));
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Only these can be reversed from the register; document movements are corrected through their documents. */
export const reversible = (kind: MovementKind) => kind === "adjustment" || kind === "opening" || kind === "bin-move";

const hasReversal = (id: string, ledger: readonly Movement[]) => ledger.some((x) => x.kind === "reversal" && x.refId === id);

/**
 * The legs one reversal covers: a bin-move and its other leg (same refId, SKU, state, owner, lot, place and time, equal size, opposite sign),
 * otherwise the movement alone. A refId can be shared by several moves, so it alone does not make a pair.
 */
export const reversalLegs = (m: Movement, ledger: readonly Movement[]): Movement[] => {
  if (m.kind !== "bin-move" || m.refId === undefined) return [m];
  const others = ledger.filter(
    (x) => x.id !== m.id && x.kind === "bin-move" && x.refId === m.refId && x.skuId === m.skuId && x.state === m.state && x.ownerId === m.ownerId && x.lotId === m.lotId && x.locationId === m.locationId && x.at === m.at && x.qty === -m.qty,
  );
  const other = others.find((x) => !hasReversal(x.id, ledger)) ?? others[0];
  return other ? [m, other] : [m];
};

/** True when a reversal exists for the movement or for the other leg of its pair. */
export const isReversed = (m: Movement, ledger: readonly Movement[]): boolean =>
  hasReversal(m.id, ledger) || (m.kind === "bin-move" && reversalLegs(m, ledger).some((x) => hasReversal(x.id, ledger)));

/** Movements dated on or before `asOf` (a YYYY-MM-DD date, the whole day counts). */
export const upTo = (movements: readonly Movement[], asOf: string) => movements.filter((m) => dateOf(m.at) <= asOf);

export const skusOfStyles = (styles: readonly Style[]): Sku[] => styles.flatMap(skusOf);

/**
 * Active SKUs at a store with nothing ready now, where the store has a stock level for it with a minimum above zero
 * or held it before (it has ledger history for the SKU there).
 */
export function stockOuts(
  movements: readonly Movement[],
  storeIds: readonly string[],
  activeSkuIds: readonly string[],
  levels: readonly Pick<StockLevel, "skuId" | "locationId" | "min">[] = [],
): { storeId: string; skuId: string }[] {
  const held = new Set(movements.map((m) => `${m.locationId}|${m.skuId}`));
  for (const l of levels) if (l.min > 0) held.add(`${l.locationId}|${l.skuId}`);
  return storeIds.flatMap((storeId) =>
    activeSkuIds
      .filter((skuId) => held.has(`${storeId}|${skuId}`) && onHand(movements, { skuId, locationId: storeId, state: "ready" }) <= 0)
      .map((skuId) => ({ storeId, skuId })),
  );
}

/** Garment stock only: fabric, trim and packaging rows (`mat-` ids) are not part of the garment reports. */
const garmentBalances = (movements: readonly Movement[], asOf: string) => balances(upTo(movements, asOf).filter((m) => !isMaterialSku(m.skuId)));

/** SKU x place x state as of a date; owners and bins are folded together. */
export function onHandRows(movements: readonly Movement[], asOf: string) {
  const sums = new Map<string, { skuId: string; locationId: string; state: StockState; qty: number }>();
  for (const r of garmentBalances(movements, asOf)) {
    const key = `${r.skuId}|${r.locationId}|${r.state}`;
    const hit = sums.get(key);
    if (hit) hit.qty = r3(hit.qty + r.qty);
    else sums.set(key, { skuId: r.skuId, locationId: r.locationId, state: r.state, qty: r.qty });
  }
  return [...sums.values()].filter((r) => r.qty !== 0);
}

export interface RegisterFilter {
  from: string;
  to: string;
  kind: MovementKind | "";
  locationId: string;
  skuId: string;
}

/** Movements in the range (both ends included), newest first. */
export function movementRegister(movements: readonly Movement[], f: RegisterFilter): Movement[] {
  return movements
    .filter(
      (m) =>
        (f.from === "" || dateOf(m.at) >= f.from) &&
        (f.to === "" || dateOf(m.at) <= f.to) &&
        (f.kind === "" || m.kind === f.kind) &&
        (f.locationId === "" || m.locationId === f.locationId) &&
        (f.skuId === "" || m.skuId === f.skuId),
    )
    .sort((a, b) => b.at.localeCompare(a.at) || b.createdAt.localeCompare(a.createdAt));
}

/** Pieces x style cost by place and owning company, as of a date. */
export function valuationRows(movements: readonly Movement[], styles: readonly Style[], asOf: string) {
  const skuCost = new Map(skusOfStyles(styles).map((k) => [k.id, styles.find((s) => s.id === k.styleId)?.cost ?? 0]));
  const sums = new Map<string, { locationId: string; ownerId: string; qty: number; value: number }>();
  for (const r of garmentBalances(movements, asOf)) {
    const key = `${r.locationId}|${r.ownerId}`;
    const hit = sums.get(key) ?? { locationId: r.locationId, ownerId: r.ownerId, qty: 0, value: 0 };
    hit.qty = r3(hit.qty + r.qty);
    hit.value = r3(hit.value + r.qty * (skuCost.get(r.skuId) ?? 0));
    sums.set(key, hit);
  }
  return [...sums.values()];
}

/**
 * Styles, pieces and value (pieces x style cost, all states, garments only) by division, section or department, as of a date.
 * Grouped by level id, so same-named levels under different parents stay apart; labels join the names with " · ". A style is grouped under its current department.
 */
export function levelRows(movements: readonly Movement[], styles: readonly Style[], tree: HierarchyTree, asOf: string, level: LevelKind) {
  const styleOfSku = new Map(skusOfStyles(styles).map((k) => [k.id, styles.find((s) => s.id === k.styleId)]));
  const sums = new Map<string, { name: string; styleIds: Set<string>; qty: number; value: number }>();
  for (const r of garmentBalances(movements, asOf)) {
    if (r.qty === 0) continue;
    const style = styleOfSku.get(r.skuId);
    const path = style?.departmentId ? levelPath(style.departmentId, tree) : null;
    const key = path ? path[level].id : "";
    const name = !path
      ? "No department"
      : level === "division"
        ? path.division.name
        : level === "section"
          ? `${path.division.name} · ${path.section.name}`
          : `${path.division.name} · ${path.section.name} · ${path.department.name}`;
    const hit = sums.get(key) ?? { name, styleIds: new Set<string>(), qty: 0, value: 0 };
    if (style) hit.styleIds.add(style.id);
    hit.qty = r3(hit.qty + r.qty);
    hit.value = r3(hit.value + r.qty * (style?.cost ?? 0));
    sums.set(key, hit);
  }
  return [...sums.values()].map((h) => ({ name: h.name, styles: h.styleIds.size, qty: h.qty, value: h.value })).sort((x, y) => x.name.localeCompare(y.name));
}

const SENT: readonly Transfer["status"][] = ["dispatched", "received", "received-short", "closed"];

/** Pieces sent, received, missing and accounted for (found, claimed, written off) per transfer, newest number first. */
export function transferRegister(transfers: readonly Transfer[]) {
  return [...transfers]
    .sort((a, b) => b.number.localeCompare(a.number))
    .map((t) => ({
      transfer: t,
      sent: SENT.includes(t.status) ? r3(t.lines.reduce((s, l) => s + (l.pickedQty ?? 0), 0)) : 0,
      received: r3(t.lines.reduce((s, l) => s + (l.receivedQty ?? 0), 0)),
      missing: t.status === "received-short" || t.status === "closed" ? totalMissing(t) : 0,
      resolved: r3((t.resolution?.lines ?? []).reduce((s, l) => s + l.found + l.claimed + l.writtenOff, 0)),
    }));
}


export const AGEING_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export interface AgeingRow {
  skuId: string;
  locationId: string;
  /** Pieces per bucket, in AGEING_BUCKETS order. */
  buckets: [number, number, number, number];
  total: number;
}

const DAY = 86_400_000;
const dayNo = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;
/** Moves inside a place: only what they net across the counted states is an arrival or a departure. */
const IN_PLACE: readonly MovementKind[] = ["state-change", "owner-change", "bin-move", "sale-reservation"];

/**
 * Age of the pieces at each place, FIFO, for what is on hand on `asOf`: every state except on-the-way.
 * Pieces that arrive (anything that adds counted pieces, including a state change out of on-the-way) form layers dated by their local day;
 * pieces that leave use up the oldest layer first. Moves between bins, states or owners inside a place are not arrivals.
 * A departure with no layer to take from waits and cancels the next arrival. Age is whole local days from the layer to `asOf`.
 */
export function ageingRows(movements: readonly Movement[], asOf: string, filter: { locationId?: string } = {}): AgeingRow[] {
  const groups = new Map<string, { skuId: string; locationId: string; events: { day: string; delta: number; order: string }[] }>();
  const nets = new Map<string, { group: string; day: string; delta: number; order: string }>();
  for (const m of upTo(movements, asOf)) {
    if (isMaterialSku(m.skuId)) continue;
    if (filter.locationId && m.locationId !== filter.locationId) continue;
    const delta = m.state === "on-the-way" ? 0 : m.qty;
    if (delta === 0) continue;
    const gk = `${m.skuId}|${m.locationId}`;
    const g = groups.get(gk) ?? { skuId: m.skuId, locationId: m.locationId, events: [] };
    groups.set(gk, g);
    const order = `${m.at}|${m.createdAt}`;
    if (IN_PLACE.includes(m.kind)) {
      const nk = `${gk}|${m.kind}|${m.refId ?? ""}|${m.at}`;
      const n = nets.get(nk) ?? { group: gk, day: dateOf(m.at), delta: 0, order };
      n.delta += delta;
      nets.set(nk, n);
    } else g.events.push({ day: dateOf(m.at), delta, order });
  }
  for (const n of nets.values()) if (Math.abs(n.delta) > 1e-9) groups.get(n.group)!.events.push({ day: n.day, delta: n.delta, order: n.order });

  const out: AgeingRow[] = [];
  for (const g of groups.values()) {
    const layers: { day: string; qty: number }[] = [];
    let owed = 0;
    for (const e of g.events.sort((a, b) => a.order.localeCompare(b.order))) {
      if (e.delta > 0) {
        const cancel = Math.min(owed, e.delta);
        owed = r3(owed - cancel);
        if (e.delta - cancel > 0) layers.push({ day: e.day, qty: r3(e.delta - cancel) });
      } else {
        let need = -e.delta;
        while (need > 1e-9 && layers.length > 0) {
          const take = Math.min(need, layers[0].qty);
          layers[0].qty = r3(layers[0].qty - take);
          need = r3(need - take);
          if (layers[0].qty <= 0) layers.shift();
        }
        owed = r3(owed + need);
      }
    }
    const buckets: AgeingRow["buckets"] = [0, 0, 0, 0];
    for (const l of layers) {
      const age = Math.max(0, dayNo(asOf) - dayNo(l.day));
      const i = age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3;
      buckets[i] = r3(buckets[i] + l.qty);
    }
    const total = r3(buckets.reduce((s, b) => s + b, 0));
    if (total > 0) out.push({ skuId: g.skuId, locationId: g.locationId, buckets, total });
  }
  return out.sort((a, b) => a.locationId.localeCompare(b.locationId) || a.skuId.localeCompare(b.skuId));
}

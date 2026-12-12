"use client";

import { localToday } from "@enzi/domain/dates";
import { useQuery } from "@tanstack/react-query";
import { AUDIT_KEY, type AuditRow } from "./local-store";

export interface AuditFilter {
  store?: string;
  by?: string;
  /** Local dates, YYYY-MM-DD, both ends included. */
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditPage {
  items: AuditRow[];
  total: number;
  /** Every record type in the trail, so a filter can list them. */
  stores: string[];
}

/** Every row in the trail, oldest first. A line that cannot be read is skipped. */
export function readAudit(): AuditRow[] {
  if (typeof window === "undefined") return [];
  const text = window.localStorage.getItem(AUDIT_KEY);
  if (!text) return [];
  return text.split("\n").flatMap((line) => {
    try {
      return [JSON.parse(line) as AuditRow];
    } catch {
      return [];
    }
  });
}

/** The trail newest first, narrowed by record type, user and local date range, one page at a time. */
export function queryAudit({ store, by, from, to, page = 1, pageSize = 25 }: AuditFilter = {}): AuditPage {
  const all = readAudit();
  const rows = all
    .filter((r) => (!store || r.store === store) && (!by || r.by === by))
    .filter((r) => {
      const day = localToday(new Date(r.at));
      return (!from || day >= from) && (!to || day <= to);
    })
    .reverse();
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, stores: [...new Set(all.map((r) => r.store))].sort() };
}

export function useAudit(filter: AuditFilter = {}) {
  return useQuery({ queryKey: ["audit", filter], queryFn: () => queryAudit(filter), gcTime: 0 });
}

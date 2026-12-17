"use client";

import { canSee } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { skusOf } from "@enzi/domain/product/style";
import { Button, Card, Skeleton, formatDateTime, formatINR } from "@enzi/ui";
import { useRef, useState } from "react";
import { outboxRepo, sentToday, useOutbox, useSend, type Recipient } from "@/src/data/outbox";
import { useSession } from "@/src/data/session";
import { AccessDenied } from "@/src/shell/access-denied";
import { PageHeader } from "@/src/shell/page-header";
import { buyingOverview } from "@/src/modules/attention/buying-numbers";
import { absoluteLink } from "@/src/shell/links";
import { formatMinor } from "@enzi/domain/finance/money";
import { useChart } from "@/src/modules/money/chart/data";
import { bookHooks, companyCode, journalHooks, periodHooks } from "@/src/modules/money/data";
import { COMPANY_IDS } from "@/src/modules/money/journals/shared";
import { pnlPack } from "@/src/modules/money/reports/pnl";
import { useMasters } from "@/src/modules/buying/masters";
import { fmtPct, useScorecard } from "@/src/modules/making/factories/scorecard";
import { ALL_ROWS, poHooks } from "@/src/modules/buying/purchase-orders/data";
import { receiptHooks } from "@/src/modules/buying/receipts/data";
import { supplierRows } from "@/src/modules/buying/reports/aggregate";
import { addDays, CHANNELS, salesByChannel } from "@/src/modules/selling/reports/aggregate";
import { useSellingData } from "@/src/modules/selling/reports/use-selling-data";
import { ALL as ALL_LEVELS, levelHooks } from "@/src/modules/stock/levels/data";
import { useMovements } from "@/src/modules/stock/ledger/data";
import { ageingRows, stockOuts } from "@/src/modules/stock/reports/aggregate";
import { ALL as ALL_STYLES, stylesHooks } from "@/src/modules/stock/styles/data";

export const REPORT_REF = "scheduled-report";

type Schedule = { id: string; name: string; when: string; roles: string[]; link: string };
const SCHEDULES: Schedule[] = [
  { id: "daily-sales", name: "Daily sales", when: "08:00 every day", roles: ["founder"], link: "/selling/reports?report=daily-sales" },
  { id: "weekly-stock-health", name: "Weekly stock health", when: "Mondays", roles: ["founder", "sourcing"], link: "/stock/reports?report=stock-outs" },
  { id: "weekly-supplier-performance", name: "Weekly supplier performance", when: "Mondays", roles: ["sourcing"], link: "/buying/reports" },
  { id: "monthly-pnl", name: "Monthly P&L pack", when: "Monthly", roles: ["founder", "finance"], link: "/money/reports?report=pnl" },
];

/** Who can press Run now; the auditor and everyone else only looks. */
const RUNNERS = ["founder", "sourcing"];
const canRunSchedule = (s: Schedule, role: string) => RUNNERS.includes(role) || (s.id === "monthly-pnl" && role === "finance");

/** The fixed report schedules. "Run now" is a demo: it writes outbox rows, nothing is sent. */
export function ScheduledReports() {
  const { user } = useSession();
  if (!canSee(user, "reports")) return <AccessDenied area="Reports" />;
  return <Schedules />;
}

function Schedules() {
  const { user, users } = useSession();
  const m = useMasters();
  const selling = useSellingData();
  const pos = poHooks.useList(ALL_ROWS);
  const receipts = receiptHooks.useList(ALL_ROWS);
  const movements = useMovements();
  const levels = levelHooks.useList(ALL_LEVELS);
  const styles = stylesHooks.useList(ALL_STYLES);
  const scorecard = useScorecard();
  const { chart, isPending: chartPending } = useChart();
  const journals = journalHooks.useList({ pageSize: 10_000 });
  const periods = periodHooks.useList({ pageSize: 10_000 });
  const books = bookHooks.useList({ pageSize: 10_000 });

  const loading = chartPending || journals.isPending || periods.isPending || books.isPending || selling.loading || pos.isPending || receipts.isPending || movements.isPending || levels.isPending || styles.isPending || m.loading || scorecard.loading;

  const headline = (id: string): { subject: string; text: string } => {
    const today = localToday();
    if (id === "daily-sales") {
      const y = addDays(today, -1);
      const rows = salesByChannel(selling.invoices, selling.notes, y, y);
      const total = rows.reduce((s, r) => s + r.net, 0);
      return {
        subject: `Daily sales for ${y}`,
        text: [...CHANNELS.map((c, i) => `${c.label}: ${formatINR(rows[i].net)}`), `Total: ${formatINR(total)}`].join("\n"),
      };
    }
    if (id === "weekly-stock-health") {
      const outs = stockOuts(
        movements.data ?? [],
        m.locations.filter((l) => l.kind === "store" && l.status !== "inactive").map((l) => l.id),
        (styles.data?.items ?? []).filter((s) => s.status === "active").flatMap(skusOf).map((k) => k.id),
        levels.data?.items ?? [],
      ).length;
      const old = Math.round(ageingRows(movements.data ?? [], today).reduce((n, r) => n + r.buckets[3], 0) * 1000) / 1000;
      return { subject: `Stock health for ${today}`, text: `Stock-outs now: ${outs}\nStock over 90 days old: ${old} pieces (/stock/reports?report=ageing)` };
    }
    if (id === "monthly-pnl") {
      const today = localToday();
      const text = COMPANY_IDS.map((c) => {
        const ccy = books.data?.items.find((b) => b.companyId === c)?.currency ?? "INR";
        const { period, pnl: p } = pnlPack(journals.data?.items ?? [], periods.data?.items ?? [], c, today, chart).columns[1]!;
        const pct = p.marginPct === null ? "no revenue" : `${p.marginPct.toFixed(1)}%`;
        return `${companyCode(c)} ${period}: revenue ${formatMinor(p.revenue, ccy)}, gross margin ${formatMinor(p.grossMargin, ccy)} (${pct}), result ${formatMinor(p.result, ccy)}`;
      }).join("\n");
      return { subject: "Monthly P&L pack (last month)", text };
    }
    const late = buyingOverview({ pos: pos.data?.items ?? [], rfqs: [], requisitions: [], awaitingDecision: 0 }, today).late.length;
    const perf = supplierRows(pos.data?.items ?? [], receipts.data?.items ?? [], today).map(
      (r) => `${m.supplier(r.supplierId)?.name ?? r.supplierId}: ${r.onTimePct === null ? "no data" : `${r.onTimePct}% on time`}`,
    );
    const quality = scorecard.rows.map((r) => `${m.supplierName(r.supplierId)}: first pass ${fmtPct(r.firstPassPct)}, defect rate ${fmtPct(r.defectRate)}`);
    return { subject: `Supplier performance for ${today}`, text: [`Late orders: ${late}`, ...perf, ...quality].join("\n") };
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Company" title="Reports" subtitle="Reports that go out on a schedule. In this demo nothing is sent: Run now writes to the outbox." />
      {loading ? (
        <Skeleton className="h-40 w-full" aria-busy />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {SCHEDULES.map((s) => (
            <ScheduleCard key={s.id} canRun={canRunSchedule(s, user.role)} schedule={s} recipients={users.filter((u) => u.status === "active" && s.roles.includes(u.role)).map((u) => ({ name: u.name, email: u.email }))} headline={() => headline(s.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function ScheduleCard({ schedule: s, recipients, headline, canRun }: { canRun: boolean; schedule: Schedule; recipients: Recipient[]; headline: () => { subject: string; text: string } }) {
  const send = useSend();
  const { data: rows } = useOutbox({ refType: REPORT_REF, refId: s.id });
  const [note, setNote] = useState("");
  const last = rows?.[0];

  const running = useRef(false);

  const run = async () => {
    if (running.current) return;
    running.current = true;
    try {
      const { subject, text } = headline();
      const today = localToday();
      const before = (await outboxRepo.list({ filters: { refType: REPORT_REF, refId: s.id }, pageSize: 10_000 })).items;
      const reachable = recipients.filter((r) => r.email);
      const duplicates = reachable.filter((r) => sentToday(before, r, "email", today));
      let written = 0;
      for (const to of recipients) written += await send.mutateAsync({ refType: REPORT_REF, refId: s.id, to, channels: ["email"], subject, text, link: s.id === "monthly-pnl" ? absoluteLink(s.link) : s.link });
      setNote(
        written > 0
          ? `Wrote ${written} ${written === 1 ? "row" : "rows"} to the outbox.`
          : reachable.length > 0 && duplicates.length === reachable.length
            ? "Already run today. Nothing new was written."
            : "Nothing was written.",
      );
    } catch {
      setNote("Could not run this report.");
    } finally {
      running.current = false;
    }
  };

  return (
    <Card className="flex flex-col gap-2 p-5" aria-label={s.name}>
      <h2 className="font-display text-lg font-semibold">{s.name}</h2>
      <p className="text-sm text-muted-foreground">{s.when} · {s.roles.join(" and ")}</p>
      <>
          <p className="text-sm">To: {recipients.length > 0 ? recipients.map((r) => r.name).join(", ") : "nobody active in these roles"}</p>
          <p className="text-sm text-muted-foreground">{last ? `Last run ${formatDateTime(last.at)}` : "Not run yet"}</p>
          {canRun && (
            <div>
              <Button variant="outline" loading={send.isPending} disabled={recipients.length === 0} onClick={() => void run()}>
                Run now (demo)
              </Button>
            </div>
          )}
          {note && (
            <p role="status" className="text-sm">
              {note}
            </p>
          )}
      </>
    </Card>
  );
}

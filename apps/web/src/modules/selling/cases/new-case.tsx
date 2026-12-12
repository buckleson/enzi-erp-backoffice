"use client";

import { can } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { addDays, CASE_KINDS, CASE_KIND_LABELS, defaultOwner, openCase, type CaseKind } from "@enzi/domain/sales/case";
import { Button, EmptyState, Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, Textarea, toast } from "@enzi/ui";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";
import { ALL as PEOPLE, customerHooks } from "../customers/data";
import { ALL, orderHooks } from "../orders/data";
import { caseHooks, caseRepo } from "./data";

const back = { label: "Selling · Customer cases", href: "/selling/cases" };

/** `?customer=<id>` and `&order=<id>` prefill the form. */
export function NewCase() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, users } = useSession();
  const { data: people, isPending } = customerHooks.useList(PEOPLE);
  const { data: orders } = orderHooks.useList(ALL);
  const create = caseHooks.useCreate();
  const working = useRef(false);
  const today = localToday();
  // A prefill only counts once it is checked against the loaded customers and orders (below).
  const [pickedCustomer, setCustomerId] = useState<string | null>(null);
  const [pickedOrder, setOrderId] = useState<string | null>(null);
  const [kind, setKind] = useState<CaseKind>("other");
  const [summary, setSummary] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");

  if (!can(user, "case.manage")) {
    return (
      <EmptyState
        title="You can view this but not change it."
        description="Only the founder or support can open a customer case."
        action={
          <Button asChild variant="outline">
            <Link href={back.href}>Back to cases</Link>
          </Button>
        }
      />
    );
  }
  if (isPending) return <Skeleton className="h-64 w-full" aria-busy />;

  const active = users.filter((u) => u.status === "active");
  const owner = ownerId || defaultOwner(users) || "";
  const known = (id: string) => (people?.items ?? []).some((c) => c.id === id);
  const customerId = pickedCustomer ?? (known(params.get("customer") ?? "") ? params.get("customer")! : "");
  const mine = (orders?.items ?? []).filter((o) => o.customerId === customerId);
  const orderId = pickedOrder ?? (mine.some((o) => o.id === params.get("order")) ? params.get("order")! : "");
  const submit = async () => {
    if (working.current) return;
    working.current = true;
    try {
      if (customerId && !known(customerId)) return setError("We could not find this customer.");
      if (orderId && !mine.some((o) => o.id === orderId)) return setError("This order is not one of this customer's orders.");
      const existing = (await caseRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items.map((c) => c.number);
      const built = openCase({ customerId, ...(orderId ? { orderId } : {}), kind, summary, ownerId: owner, dueDate: dueDate || addDays(today, 2), users, existingNumbers: existing }, user, today);
      if (!built.ok) return setError(built.error);
      setError("");
      const row = await create.mutateAsync(built.value);
      toast(`${row.number} is open.`);
      router.push(recordHref("cases", row.id));
    } finally {
      working.current = false;
    }
  };

  return (
    <form
      noValidate
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <PageHeader eyebrow="Selling" title="Open a case" subtitle="Write down what the customer reported." back={back} />
      <Field label="Customer" htmlFor="case-customer">
        <Select value={customerId} onValueChange={(v) => { setCustomerId(v); setOrderId(""); }}>
          <SelectTrigger id="case-customer">
            <SelectValue placeholder="Choose a customer" />
          </SelectTrigger>
          <SelectContent>
            {(people?.items ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name ?? c.phone}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Order (optional)" htmlFor="case-order">
        <Select value={orderId || "none"} onValueChange={(v) => setOrderId(v === "none" ? "" : v)}>
          <SelectTrigger id="case-order">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No order</SelectItem>
            {mine.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.number}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Kind" htmlFor="case-kind">
        <Select value={kind} onValueChange={(v) => setKind(v as CaseKind)}>
          <SelectTrigger id="case-kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CASE_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {CASE_KIND_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Summary" htmlFor="case-summary">
        <Textarea id="case-summary" value={summary} onChange={(e) => { setSummary(e.target.value); setError(""); }} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Owner" htmlFor="case-owner">
          <Select value={owner} onValueChange={setOwnerId}>
            <SelectTrigger id="case-owner">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {active.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Due" htmlFor="case-due">
          <Input id="case-due" type="date" value={dueDate || addDays(today, 2)} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" disabled={create.isPending}>
          Open case
        </Button>
      </div>
    </form>
  );
}

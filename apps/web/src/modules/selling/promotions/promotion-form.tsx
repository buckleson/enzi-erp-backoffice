"use client";

import { can } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { PROMOTION_KINDS, PromotionSchema } from "@enzi/domain/sales/promotion";
import { Button, EmptyState, Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, toast } from "@enzi/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useSession } from "@/src/data/session";
import { PageHeader } from "@/src/shell/page-header";
import { ReadOnlyNotice } from "../../buying/read-only";
import { ALL as ALL_STYLES, stylesHooks } from "../../stock/styles/data";
import { ALL, promotionHooks, promotionRepo, type PromotionRow } from "./data";
import { KIND_LABEL } from "./promotions-list";

const BACK = { label: "Back to promotions", href: "/selling/promotions" };

export function PromotionForm({ id }: { id?: string }) {
  const { user } = useSession();
  const { data: existing, isPending } = promotionHooks.useOne(id);
  if (!can(user, "promotion.manage")) return <ReadOnlyNotice back={BACK} description="The founder sets up promotions." />;
  if (id && isPending) return <Skeleton className="h-40 w-full" aria-busy />;
  if (id && !existing) return <EmptyState title="We could not find this promotion." action={<Link href={BACK.href} className="text-sm font-medium text-primary-text underline">{BACK.label}</Link>} />;
  return <FormBody existing={existing ?? undefined} />;
}

function FormBody({ existing }: { existing?: PromotionRow }) {
  const router = useRouter();
  const create = promotionHooks.useCreate();
  const update = promotionHooks.useUpdate();
  const styles = stylesHooks.useList(ALL_STYLES);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(existing?.name ?? "");
  const [kind, setKind] = useState<string>(existing?.kind ?? "code");
  const [pct, setPct] = useState(existing?.pct.toString() ?? "");
  const [code, setCode] = useState(existing?.code ?? "");
  const [buyQty, setBuyQty] = useState(existing?.buyQty?.toString() ?? "");
  const [getQty, setGetQty] = useState(existing?.getQty?.toString() ?? "");
  const [styleCodes, setStyleCodes] = useState<string[]>(existing?.styleCodes ?? []);
  const [startsOn, setStartsOn] = useState(existing?.startsOn ?? localToday());
  const [endsOn, setEndsOn] = useState(existing?.endsOn ?? "");
  const [birthday, setBirthday] = useState(existing?.birthday ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = {
      name: name.trim(),
      kind,
      pct: num(pct) ?? NaN,
      code: kind === "code" ? code.trim() : undefined,
      buyQty: kind === "buy-x-get-y" ? num(buyQty) : undefined,
      getQty: kind === "buy-x-get-y" ? num(getQty) : undefined,
      styleCodes,
      startsOn,
      endsOn,
      birthday: kind === "member" && birthday ? true : undefined,
    };
    const parsed = PromotionSchema.safeParse({ id: existing?.id ?? "new", ...input });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.path[0] === "name" ? "Enter a name." : issue.code === "invalid_type" ? "Fill this in." : issue.message;
      setErrors(next);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      // The stored rows at save time, not the list query, which may not have loaded yet.
      const stored = parsed.data.code ? (await promotionRepo.list(ALL)).items : [];
      const taken = stored.find(
        (o) => o.id !== existing?.id && o.code?.trim().toLowerCase() === parsed.data.code!.toLowerCase() && o.startsOn <= parsed.data.endsOn && parsed.data.startsOn <= o.endsOn,
      );
      if (taken) {
        setErrors({ code: `Code ${parsed.data.code} is already used by ${taken.name} on those dates.` });
        saving.current = false;
        setBusy(false);
        return;
      }
      setErrors({});
      const { id: _id, ...rest } = parsed.data;
      if (existing) {
        await update.mutateAsync({ id: existing.id, patch: rest });
        toast("The promotion is saved.");
      } else {
        await create.mutateAsync(rest);
        toast("The promotion is added.");
      }
      router.push(BACK.href);
    } catch (err) {
      toast(err instanceof Error ? err.message : "The promotion could not be saved.");
      saving.current = false;
      setBusy(false);
    }
  };

  const toggle = (c: string) => setStyleCodes((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));

  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6">
      <PageHeader eyebrow="Selling" title={existing ? "Edit this promotion" : "Add a promotion"} subtitle="Applies at the till and on web orders while it is live." back={{ label: "Selling · Promotions", href: BACK.href }} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="pr-name" error={errors.name}>
          <Input id="pr-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Kind" htmlFor="pr-kind">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger id="pr-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMOTION_KINDS.map((k) => (
                <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Percent off" htmlFor="pr-pct" hint={kind === "buy-x-get-y" ? "100 makes the free pieces free." : undefined} error={errors.pct && "Enter a percent from 1 to 100."}>
          <Input id="pr-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
        </Field>
        {kind === "code" && (
          <Field label="Code" htmlFor="pr-code" error={errors.code}>
            <Input id="pr-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
        )}
        {kind === "buy-x-get-y" && (
          <>
            <Field label="Buy quantity" htmlFor="pr-buy" error={errors.buyQty && "Enter a whole number, 1 or more."}>
              <Input id="pr-buy" inputMode="numeric" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} />
            </Field>
            <Field label="Get quantity" htmlFor="pr-get" error={errors.getQty && "Enter a whole number, 1 or more."}>
              <Input id="pr-get" inputMode="numeric" value={getQty} onChange={(e) => setGetQty(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Starts on" htmlFor="pr-from" error={errors.startsOn}>
          <Input id="pr-from" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </Field>
        <Field label="Ends on" htmlFor="pr-to" hint="The last day it applies." error={errors.endsOn}>
          <Input id="pr-to" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
        </Field>
      </div>
      {kind === "member" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={birthday} onChange={(e) => setBirthday(e.target.checked)} />
          Only in the member&apos;s birthday month
        </label>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Styles</legend>
        <p className="text-xs text-muted-foreground">Leave all unticked for every style.</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {(styles.data?.items ?? []).map((s) => (
            <label key={s.code} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={styleCodes.includes(s.code)} onChange={() => toggle(s.code)} />
              {s.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>Save promotion</Button>
        <Button variant="outline" asChild>
          <Link href={BACK.href}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}

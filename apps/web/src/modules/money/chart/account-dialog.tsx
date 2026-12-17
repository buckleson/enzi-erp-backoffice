"use client";

import { ACCOUNT_SUBTYPES, type AccountSubType, type AccountType } from "@enzi/domain/finance/books";
import { accountProblem, isSystem, type Account } from "@enzi/domain/finance/chart";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@enzi/ui";
import { useState, type FormEvent } from "react";

export const TYPE_LABELS: Record<AccountType, string> = {
  asset: "Asset",
  liability: "Liability",
  equity: "Equity",
  income: "Income",
  expense: "Expense",
};

export const SUBTYPE_LABELS: Record<AccountSubType, string> = {
  cash: "Cash and bank",
  receivable: "Receivable",
  inventory: "Inventory",
  "current-asset": "Other current asset",
  "fixed-asset": "Fixed asset",
  payable: "Payable",
  tax: "Tax",
  "current-liability": "Other current liability",
  "long-term-liability": "Long-term liability",
  equity: "Equity",
  sales: "Sales",
  "sales-returns": "Sales returns",
  "other-income": "Other income",
  "exchange-gain": "Exchange gain",
  "cost-of-sales": "Cost of sales",
  "price-variance": "Price variance",
  "operating-expense": "Operating expense",
  "exchange-loss": "Exchange loss",
};

const TYPES = Object.keys(TYPE_LABELS) as AccountType[];
const NONE = "none";

export type AccountValues = Pick<Account, "code" | "name" | "type" | "subType" | "parentId">;

type Props = {
  /** The saved record being edited; absent when adding. */
  existing?: Account;
  records: readonly Account[];
  posted: ReadonlySet<string>;
  onSave: (values: AccountValues) => Promise<void>;
  onClose: () => void;
};

export function AccountDialog({ existing, records, posted, onSave, onClose }: Props) {
  const base = existing;
  const system = base !== undefined && isSystem(base.code);
  const locked = system || (existing !== undefined && posted.has(existing.code));
  const [code, setCode] = useState(base?.code ?? "");
  const [name, setName] = useState(base?.name ?? "");
  const [type, setType] = useState<AccountType>(base?.type ?? "expense");
  const [subType, setSubType] = useState<string>(base?.subType ?? "operating-expense");
  const [parentId, setParentId] = useState<string>(existing?.parentId ?? NONE);
  const [errors, setErrors] = useState<{ name?: string; code?: string; parent?: string }>({});

  const headings = records.filter(
    (r) =>
      r.id !== existing?.id &&
      !isSystem(r.code) &&
      !r.parentId &&
      !posted.has(r.code) &&
      r.type === type &&
      r.subType === subType &&
      (r.status === "active" || r.id === existing?.parentId),
  );

  const pickType = (t: AccountType) => {
    setType(t);
    setSubType(ACCOUNT_SUBTYPES[t][0]);
    setParentId(NONE);
  };
  const pickSubType = (s: string) => {
    setSubType(s);
    setParentId(NONE);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
      setErrors({ name: "Enter a name of up to 60 letters." });
      return;
    }
    const now = existing?.createdAt ?? "";
    const next: Account = {
      id: existing?.id ?? "new",
      createdAt: now,
      updatedAt: now,
      code,
      name: trimmed,
      type,
      subType,
      status: existing?.status ?? "active",
      ...(parentId !== NONE ? { parentId } : {}),
    };
    const problem = accountProblem(next, existing, records, posted);
    if (problem) {
      setErrors(/heading|Under /.test(problem) && parentId !== NONE ? { parent: problem } : { code: problem });
      return;
    }
    await onSave({ code, name: trimmed, type, subType: subType as AccountSubType, parentId: next.parentId });
  };

  const readOnly = (label: string, value: string) => (
    <Field label={label} htmlFor={`ac-ro-${label}`} hint={system ? "A system account: this cannot change." : "Used in journals"}>
      <p id={`ac-ro-${label}`} className="text-sm">{value}</p>
    </Field>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle className="font-display text-base font-semibold">{existing ? "Edit account" : "Add account"}</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          The code starts with 1 for assets, 2 liabilities, 3 equity, 4 income and 5 to 8 expenses.
        </DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {locked ? (
            readOnly("Code", code)
          ) : (
            <Field label="Code" htmlFor="ac-code" error={errors.code}>
              <Input id="ac-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
          )}
          <Field label="Name" htmlFor="ac-name" error={errors.name}>
            <Input id="ac-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {locked ? (
            <>
              {readOnly("Type", TYPE_LABELS[type])}
              {readOnly("Sub-type", SUBTYPE_LABELS[subType as AccountSubType])}
            </>
          ) : (
            <>
              <Field label="Type" htmlFor="ac-type">
                <Select value={type} onValueChange={(v) => pickType(v as AccountType)}>
                  <SelectTrigger id="ac-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TYPES.map((t) => <SelectItem key={t} value={t}>{TYPE_LABELS[t]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Sub-type" htmlFor="ac-subtype">
                <Select value={subType} onValueChange={pickSubType}>
                  <SelectTrigger id="ac-subtype"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_SUBTYPES[type].map((s) => <SelectItem key={s} value={s}>{SUBTYPE_LABELS[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          <Field label="Heading" htmlFor="ac-heading" error={errors.parent}>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger id="ac-heading"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>No heading</SelectItem>
                {headings.map((h) => <SelectItem key={h.id} value={h.id}>{`${h.code} ${h.name}`}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit">{existing ? "Save changes" : "Add account"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

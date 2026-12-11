"use client";

import { Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton } from "@enzi/ui";
import Link from "next/link";
import { PageHeader } from "@/src/shell/page-header";
import { GROUP_ORDER, type Task } from "./build";
import { useMyTasks } from "./data";

export function TasksPage() {
  const { loading, tasks } = useMyTasks();
  const groups = GROUP_ORDER.filter((g) => tasks.some((t) => t.group === g));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Warehouse" title="My tasks" subtitle="What waits for you, from the documents as they stand." />
      {loading ? (
        <Skeleton className="h-40 w-full" aria-busy />
      ) : tasks.length === 0 ? (
        <EmptyState title="Nothing waits for you." />
      ) : (
        groups.map((g) => (
          <Card key={g}>
            <CardHeader>
              <CardTitle>
                <h2>{g}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2">
                {tasks.filter((t: Task) => t.group === g).map((t) => (
                  <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={t.href} className="font-semibold text-primary-text underline">
                      {t.title}
                    </Link>
                    <span>
                      {t.count} {t.unit}
                      {t.due ? ` · ${t.due}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

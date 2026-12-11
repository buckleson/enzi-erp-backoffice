"use client";

import { useMemo } from "react";
import { useSession } from "@/src/data/session";
import { receiptHooks } from "@/src/modules/buying/receipts/data";
import { customerReturnHooks } from "@/src/modules/selling/customer-returns/data";
import { shipmentHooks } from "@/src/modules/selling/shipments/repo";
import { countHooks } from "@/src/modules/stock/counts/data";
import { transferHooks } from "@/src/modules/stock/transfers/data";
import { arrivalHooks } from "../arrivals/data";
import { manifestHooks } from "../manifests/data";
import { usePutaway } from "../putaway/data";
import { transferBatchHooks } from "../transfer-batches/data";
import { buildTasks, type Task } from "./build";

const ALL = { pageSize: Number.MAX_SAFE_INTEGER };

/** The tasks waiting for the signed-in user. */
export function useMyTasks(): { loading: boolean; tasks: Task[] } {
  const { user } = useSession();
  const d = usePutaway();
  const arrivals = arrivalHooks.useList(ALL);
  const receipts = receiptHooks.useList(ALL);
  const transfers = transferHooks.useList(ALL);
  const batches = transferBatchHooks.useList(ALL);
  const shipments = shipmentHooks.useList(ALL);
  const manifests = manifestHooks.useList(ALL);
  const returns = customerReturnHooks.useList(ALL);
  const counts = countHooks.useList(ALL);
  const all = [arrivals, receipts, transfers, batches, shipments, manifests, returns, counts];
  const loading = d.loading || all.some((q) => q.isPending);
  const tasks = useMemo(
    () =>
      loading
        ? []
        : buildTasks(
            {
              warehouseId: d.place?.id,
              arrivals: arrivals.data!.items,
              receipts: receipts.data!.items,
              ledger: d.ledger,
              transfers: transfers.data!.items,
              batches: batches.data!.items,
              shipments: shipments.data!.items,
              manifests: manifests.data!.items,
              returns: returns.data!.items,
              counts: counts.data!.items,
            },
            user,
          ),
    [loading, user, d.place?.id, d.ledger, arrivals.data, receipts.data, transfers.data, batches.data, shipments.data, manifests.data, returns.data, counts.data],
  );
  return { loading, tasks };
}

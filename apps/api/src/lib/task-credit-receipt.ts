import type { GenerationTaskSummary, TaskCreditReceipt } from "@repo/shared";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { creditRecords, generationTasks } from "../db/schema";

type CreditTask = Pick<
  GenerationTaskSummary,
  "id" | "creditsReserved" | "creditsReservationStatus"
>;

function isSettled(task: CreditTask) {
  return (
    task.creditsReservationStatus === "consumed" || task.creditsReservationStatus === "refunded"
  );
}

// A partial settlement overwrites the task's creditsReserved with its final charge.
// Read the original debit and reversal together, and reconcile them with the task snapshot.
function projectReceipt(task: CreditTask, amounts?: number[]): TaskCreditReceipt {
  const reservationStatus = task.creditsReservationStatus;
  const unknown = {
    reservationStatus,
    reserved: reservationStatus === "reserved" ? task.creditsReserved : null,
    refunded: null,
    netCharged: null,
  };
  if (!amounts || !isSettled(task)) return unknown;

  const debits = amounts.filter((amount) => amount < 0);
  const refunds = amounts.filter((amount) => amount > 0);
  if (debits.length > 1 || refunds.length > 1) return unknown;

  const reserved = Math.abs(debits[0] ?? 0);
  const refunded = refunds[0] ?? 0;
  const netCharged = reserved - refunded;
  if (netCharged < 0) return unknown;
  if (reservationStatus === "refunded") {
    if (reserved !== task.creditsReserved || netCharged !== 0) return unknown;
  } else if (netCharged !== task.creditsReserved) {
    return unknown;
  }
  return { reservationStatus, reserved, refunded, netCharged };
}

export async function withTaskCreditReceipts<T extends CreditTask>(
  userId: string,
  tasks: T[],
  reader: Pick<typeof db, "select"> = db,
) {
  const ids = tasks.filter(isSettled).map((task) => task.id);
  // The task status and its ledger entries must come from the same committed snapshot.
  const rows = ids.length
    ? await reader
        .select({
          id: generationTasks.id,
          creditsReserved: generationTasks.creditsReserved,
          creditsReservationStatus: generationTasks.creditsReservationStatus,
          amount: creditRecords.amount,
        })
        .from(generationTasks)
        .leftJoin(
          creditRecords,
          and(
            eq(creditRecords.userId, generationTasks.userId),
            sql`${creditRecords.metadata}->>'taskId' = ${generationTasks.id}::text`,
            inArray(creditRecords.type, [
              "generation",
              "video",
              "decompose",
              "upscale",
              "background_remove",
              "inpaint",
              "generation_refund",
              "video_refund",
              "decompose_refund",
              "upscale_refund",
              "background_remove_refund",
              "inpaint_refund",
            ]),
          ),
        )
        .where(
          and(
            eq(generationTasks.userId, userId),
            inArray(generationTasks.id, ids),
            isNull(generationTasks.deletedAt),
          ),
        )
    : [];
  const snapshots = new Map(tasks.map((task) => [task.id, task]));
  const byTask = new Map<string, number[]>();
  for (const row of rows) {
    const original = snapshots.get(row.id);
    if (
      row.creditsReservationStatus !== original?.creditsReservationStatus ||
      row.creditsReserved !== original.creditsReserved
    )
      continue;
    const amounts = byTask.get(row.id) ?? [];
    if (row.amount !== null) amounts.push(row.amount);
    byTask.set(row.id, amounts);
  }
  return tasks.map((task) => ({
    ...task,
    creditReceipt: projectReceipt(task, byTask.get(task.id)),
  }));
}

import { extractImageTaskPayload, RUNNING_TASK_CANCEL_AFTER_MS } from "@repo/shared";
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { generationAttempts, generationTasks } from "../db/schema";
import { clearDelivery } from "../worker/delivery-checkpoint";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";
import { refundTaskReservation } from "./balance-service";
import { isDesktopMode } from "./desktop-security";
import { getRefundLedgerTypeForTaskType } from "./generation-task-pricing";
import { toSummary } from "./generation-task-queue-metadata";

type GenerationTask = typeof generationTasks.$inferSelect;
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const WORKFLOW_CANCELABLE_STATUSES = ["awaiting_submission", "queued"] as const;

function isWorkflowCancelableStatus(status: GenerationTask["status"]): boolean {
  return (WORKFLOW_CANCELABLE_STATUSES as readonly string[]).includes(status);
}

function refundTypeForTask(task: GenerationTask) {
  if (task.type === "image_generate") {
    try {
      if (extractImageTaskPayload(task.requestPayload).operation === "decompose") {
        return "decompose_refund";
      }
    } catch {
      // Malformed legacy payloads retain the task-type refund fallback.
    }
  }
  return getRefundLedgerTypeForTaskType(task.type);
}

async function refundWorkflowReservation(tx: DbTransaction, task: GenerationTask) {
  if (task.reservationStatus !== "reserved") return false;

  // Keep the reserved -> refunded transition in the idempotent refund service.
  await refundTaskReservation(
    {
      taskId: task.id,
      refundType: refundTypeForTask(task),
      refundReason: "task_cancelled",
    },
    tx,
  );
  return true;
}

async function cancelWorkflowTask(
  tx: DbTransaction,
  task: GenerationTask,
  now: Date,
): Promise<{ task: GenerationTask; terminal: boolean } | null> {
  if (isWorkflowCancelableStatus(task.status)) {
    const [updatedTask] = await tx
      .update(generationTasks)
      .set({
        status: "cancelled",
        finishedAt: now,
        stateVersion: sql`${generationTasks.stateVersion} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(generationTasks.id, task.id),
          eq(generationTasks.executionEngine, "cloudflare_workflow"),
          eq(generationTasks.status, task.status),
          eq(generationTasks.stateVersion, task.stateVersion),
        ),
      )
      .returning();

    if (!updatedTask) return null;
    const wasReserved = await refundWorkflowReservation(tx, updatedTask);
    return {
      task: wasReserved
        ? { ...updatedTask, reservationStatus: "refunded" as const, chargedMicroUsd: 0 }
        : updatedTask,
      terminal: true,
    };
  }

  if (task.status !== "running") return null;
  if (task.executionPhase === "submission_unknown") {
    const staleRunning = new Date(now.getTime() - RUNNING_TASK_CANCEL_AFTER_MS);
    if (!task.startedAt || task.startedAt > staleRunning) return null;

    const [updatedTask] = await tx
      .update(generationTasks)
      .set({
        status: "cancelled",
        executionPhase: null,
        cancellationRequestedAt: now,
        finishedAt: now,
        stateVersion: sql`${generationTasks.stateVersion} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(generationTasks.id, task.id),
          eq(generationTasks.executionEngine, "cloudflare_workflow"),
          eq(generationTasks.status, "running"),
          eq(generationTasks.executionPhase, "submission_unknown"),
          eq(generationTasks.stateVersion, task.stateVersion),
        ),
      )
      .returning();
    if (!updatedTask) return null;

    await tx
      .update(generationAttempts)
      .set({ status: "cancelled", finishedAt: now, updatedAt: now })
      .where(
        and(
          eq(generationAttempts.taskId, task.id),
          inArray(generationAttempts.status, [
            "prepared",
            "submitting",
            "submitted",
            "submission_unknown",
            "waiting_provider",
          ]),
        ),
      );
    const wasReserved = await refundWorkflowReservation(tx, updatedTask);
    return {
      task: wasReserved
        ? { ...updatedTask, reservationStatus: "refunded" as const, chargedMicroUsd: 0 }
        : updatedTask,
      terminal: true,
    };
  }
  if (task.cancellationRequestedAt) return { task, terminal: false };

  const [updatedTask] = await tx
    .update(generationTasks)
    .set({
      cancellationRequestedAt: now,
      stateVersion: sql`${generationTasks.stateVersion} + 1`,
      updatedAt: now,
    })
    .where(
      and(
        eq(generationTasks.id, task.id),
        eq(generationTasks.executionEngine, "cloudflare_workflow"),
        eq(generationTasks.status, "running"),
        isNull(generationTasks.cancellationRequestedAt),
        eq(generationTasks.stateVersion, task.stateVersion),
      ),
    )
    .returning();

  return updatedTask ? { task: updatedTask, terminal: false } : null;
}

async function cancelLegacyTask(
  tx: DbTransaction,
  task: GenerationTask,
  now: Date,
): Promise<GenerationTask | null> {
  const staleRunning = new Date(now.getTime() - RUNNING_TASK_CANCEL_AFTER_MS);
  const canCancel =
    task.status === "awaiting_submission" ||
    task.status === "queued" ||
    (task.status === "running" &&
      task.startedAt !== null &&
      task.startedAt.getTime() <= staleRunning.getTime());
  if (!canCancel) return null;

  const [updatedTask] = await tx
    .update(generationTasks)
    .set({
      status: "cancelled",
      finishedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(generationTasks.id, task.id),
        eq(generationTasks.executionEngine, "legacy_worker"),
        eq(generationTasks.status, task.status),
        task.status === "running"
          ? lte(generationTasks.startedAt, staleRunning)
          : eq(generationTasks.status, task.status),
      ),
    )
    .returning();

  if (!updatedTask) return null;
  await clearDelivery(updatedTask.id, tx);
  if (updatedTask.reservationStatus !== "reserved") return updatedTask;

  await refundTaskReservation(
    {
      taskId: updatedTask.id,
      refundType: refundTypeForTask(updatedTask),
      refundReason: "task_cancelled",
    },
    tx,
  );
  return { ...updatedTask, reservationStatus: "refunded", chargedMicroUsd: 0 };
}

export async function cancelGenerationTasks(input: { userId: string; taskIds: string[] }) {
  if (input.taskIds.length === 0) return [];

  return db.transaction(async (tx) => {
    const now = new Date();
    const candidates = await tx
      .select()
      .from(generationTasks)
      .where(
        and(eq(generationTasks.userId, input.userId), inArray(generationTasks.id, input.taskIds)),
      )
      .orderBy(asc(generationTasks.createdAt))
      .for("update");

    const changedTasks: GenerationTask[] = [];
    const terminalTaskIds: string[] = [];

    for (const task of candidates) {
      if (
        isDesktopMode() &&
        task.provider === "desktop_cloud" &&
        (task.status === "running" || task.status === "queued")
      ) {
        const [pending] = await tx
          .update(generationTasks)
          .set({ cancellationRequestedAt: now, nextAttemptAt: null, updatedAt: now })
          .where(eq(generationTasks.id, task.id))
          .returning();
        changedTasks.push(pending);
        continue;
      }
      const changed =
        task.executionEngine === "cloudflare_workflow"
          ? await cancelWorkflowTask(tx, task, now)
          : { task: await cancelLegacyTask(tx, task, now), terminal: true };
      if (!changed?.task) continue;

      changedTasks.push(changed.task);
      if (changed.terminal) terminalTaskIds.push(changed.task.id);
    }

    for (const taskId of terminalTaskIds) {
      await reconcileAgentGenerationTaskOutcomeTx(tx, taskId);
    }

    const requestOrder = new Map(input.taskIds.map((taskId, index) => [taskId, index]));
    changedTasks.sort((left, right) => {
      const byCreatedAt = left.createdAt.getTime() - right.createdAt.getTime();
      if (byCreatedAt !== 0) return byCreatedAt;
      return (requestOrder.get(left.id) ?? 0) - (requestOrder.get(right.id) ?? 0);
    });
    return changedTasks.map((task) => toSummary(task));
  });
}

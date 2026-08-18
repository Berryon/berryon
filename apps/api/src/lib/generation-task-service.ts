import { randomUUID } from "node:crypto";
import type {
  DecomposeImageRequest,
  DecomposeImageTaskPayload,
  EditVideo,
  GenerateVideo,
  GenerationTaskMetadata,
} from "@repo/shared";
import { RUNNING_TASK_CANCEL_AFTER_MS } from "@repo/shared";
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "../db";
import { generationDispatchOutbox, generationTasks } from "../db/schema";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";
import { refundCredits } from "./credits-service";
import { getGenerationExecutionEngine } from "./generation-execution-engine";
import {
  assertIdempotentReplayMatches,
  getValidatedGenerationIdempotencyKey,
  isUniqueViolation,
} from "./generation-task-idempotency";
import { buildGenerationTaskMetric } from "./generation-task-metrics";
import {
  type ExpandImageTaskRequest,
  type GenerateImageTaskRequest,
  type RemoveBackgroundTaskRequest,
  type UpscaleImageTaskRequest,
  buildRequestPayload,
  getCreditRecordType,
  getCreditsToReserve,
  getDbTaskType,
  getProviderModel,
  getRefundCreditRecordTypeForTaskType,
} from "./generation-task-pricing";
import { addQueueMetadata, toSummary } from "./generation-task-queue-metadata";
import {
  GenerationTaskSubmissionError,
  assertCanExecuteGenerationTaskProvider,
  assertCanUseGenerationTaskModel,
  assertProjectAccessTx,
  createActiveGenerationLimitError,
  getActiveTaskCountTx,
  getGenerationPlanEntitlementsTx,
  reserveCreditsForTaskTx,
} from "./generation-task-service-helpers";
import {
  type ProviderAvailabilityService,
  getGenerationTaskProvider,
} from "./image-provider-routing";
import {
  getLayerizeBillingFromPayload,
  markComplimentaryReservationTx,
  resolveLayerizeBillingForSubmissionTx,
  withLayerizeBillingMetadata,
} from "./layerize-billing";
import { appLogger } from "./logger";

export {
  BACKEND_ACTIVE_TASK_LIMIT,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";
export { retryGenerationTasks } from "./generation-task-retry-service";

type SubmitTaskCommon<T extends string, Request> = {
  type: T;
  userId: string;
  projectId: string | null;
  aiService: ProviderAvailabilityService;
  request: Request;
  metadata?: GenerationTaskMetadata;
  source?: "ui" | "agent" | "marketing_tool";
};
type SubmitGenerationTaskInput =
  | SubmitTaskCommon<"image_generate", GenerateImageTaskRequest>
  | SubmitTaskCommon<"video_edit", EditVideo>
  | SubmitTaskCommon<"video_generate", GenerateVideo>
  | SubmitTaskCommon<"image_upscale", UpscaleImageTaskRequest>
  | SubmitTaskCommon<"image_background_remove", RemoveBackgroundTaskRequest>
  | SubmitTaskCommon<"image_expand", ExpandImageTaskRequest>
  | SubmitTaskCommon<"image_decompose", DecomposeImageRequest | DecomposeImageTaskPayload>;

type SubmitGenerationTaskOptions = {
  taskId?: string;
  idempotencyKey?: string;
};

async function toSubmissionResponse(task: typeof generationTasks.$inferSelect, replayed: boolean) {
  const [summary] = await addQueueMetadata([task]);
  appLogger.info(
    buildGenerationTaskMetric("generation_task_submitted", {
      taskId: task.id,
      userId: task.userId,
      projectId: task.projectId,
      source: task.source,
      status: task.status,
      provider: task.provider,
      providerModel: task.providerModel,
      creditsReserved: task.creditsReserved,
      executionEngine: task.executionEngine,
      replayed,
    }),
    replayed ? "generation task submission replayed" : "generation task submitted",
  );
  return summary;
}

export async function submitGenerationTask(
  input: SubmitGenerationTaskInput,
  options?: SubmitGenerationTaskOptions,
) {
  const providerModel = getProviderModel(input);
  const { provider, registeredProvider } = getGenerationTaskProvider({
    taskType: input.type,
    providerModel,
    request: input.type === "image_generate" ? input.request : undefined,
  });
  const creditRecordType = getCreditRecordType(input.type);
  const dbTaskType = getDbTaskType(input.type);
  const taskId = options?.taskId ?? randomUUID();
  const executionEngine = getGenerationExecutionEngine(input.userId);
  const idempotencyKey = getValidatedGenerationIdempotencyKey(
    options?.idempotencyKey,
    executionEngine,
  );
  const source = input.source ?? "ui";
  const replayIdentity = {
    projectId: input.projectId,
    source,
    type: dbTaskType,
    providerModel,
  };

  if (idempotencyKey) {
    const [existing] = await db
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          eq(generationTasks.idempotencyKey, idempotencyKey),
        ),
      );
    if (existing) {
      assertIdempotentReplayMatches(existing, replayIdentity);
      return toSubmissionResponse(existing, true);
    }
  }

  const standardCreditsToReserve = await getCreditsToReserve(input);
  const baseRequestPayload = buildRequestPayload(input);
  assertCanExecuteGenerationTaskProvider(input.aiService, {
    provider,
    registeredProvider,
    providerModel,
  });

  const createTask = () =>
    db.transaction(async (tx) => {
      if (idempotencyKey) {
        const [existing] = await tx
          .select()
          .from(generationTasks)
          .where(
            and(
              eq(generationTasks.userId, input.userId),
              eq(generationTasks.idempotencyKey, idempotencyKey),
            ),
          );
        if (existing) {
          assertIdempotentReplayMatches(existing, replayIdentity);
          return existing;
        }
      }

      const plan = await getGenerationPlanEntitlementsTx(tx, input.userId);
      assertCanUseGenerationTaskModel({
        effectiveTier: plan.effectiveTier,
        providerModel,
      });

      if (input.projectId) {
        await assertProjectAccessTx(tx, {
          projectId: input.projectId,
          userId: input.userId,
        });
      }

      const activeTaskCount = await getActiveTaskCountTx(tx, input.userId);
      const activeTaskLimit = plan.entitlements.maxActiveGenerationTasks;

      const shouldAwaitSubmission = input.source === "agent" && activeTaskCount >= activeTaskLimit;
      if (!shouldAwaitSubmission && activeTaskCount >= activeTaskLimit) {
        throw createActiveGenerationLimitError({
          limit: activeTaskLimit,
          activeCount: activeTaskCount,
          upgradeAvailable: plan.effectiveTier !== "studio",
        });
      }

      const layerizeBilling =
        input.type === "image_decompose"
          ? await resolveLayerizeBillingForSubmissionTx(tx, input.userId)
          : null;
      const creditsToReserve = layerizeBilling?.complimentary ? 0 : standardCreditsToReserve;
      const requestPayload =
        layerizeBilling && "operation" in baseRequestPayload
          ? withLayerizeBillingMetadata(baseRequestPayload, layerizeBilling)
          : baseRequestPayload;

      await tx.insert(generationTasks).values({
        id: taskId,
        projectId: input.projectId,
        userId: input.userId,
        type: dbTaskType,
        source,
        status: shouldAwaitSubmission ? "awaiting_submission" : "queued",
        priority: plan.entitlements.queuePriority,
        requestPayload: requestPayload as Record<string, unknown>,
        provider,
        providerModel,
        idempotencyKey,
        executionEngine,
        workflowInstanceId: executionEngine === "cloudflare_workflow" ? taskId : null,
        executionPhase:
          executionEngine === "cloudflare_workflow" && !shouldAwaitSubmission
            ? "dispatching"
            : null,
      });

      if (!shouldAwaitSubmission) {
        if (layerizeBilling?.complimentary) {
          await markComplimentaryReservationTx(tx, taskId);
        }
        try {
          if (creditsToReserve > 0) {
            await reserveCreditsForTaskTx(tx, {
              userId: input.userId,
              taskId,
              amount: creditsToReserve,
              type: creditRecordType,
              metadata: {
                ...(input.projectId ? { projectId: input.projectId } : {}),
                taskType: input.type,
                provider,
                providerModel,
                ...(layerizeBilling ? { layerizeBilling } : {}),
              },
            });
          }
        } catch (error) {
          if (error instanceof Error && error.message === "Insufficient credits") {
            throw new GenerationTaskSubmissionError(
              "Insufficient credits to submit generation task",
              402,
              "INSUFFICIENT_CREDITS",
            );
          }
          throw error;
        }

        if (executionEngine === "cloudflare_workflow") {
          await tx.insert(generationDispatchOutbox).values({
            taskId,
            workflowInstanceId: taskId,
          });
        }
      }

      const [taskRecord] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, taskId));

      return taskRecord;
    });

  let task: typeof generationTasks.$inferSelect;
  try {
    task = await createTask();
  } catch (error) {
    if (!idempotencyKey || !isUniqueViolation(error)) throw error;
    const [existing] = await db
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          eq(generationTasks.idempotencyKey, idempotencyKey),
        ),
      );
    if (!existing) throw error;
    assertIdempotentReplayMatches(existing, replayIdentity);
    task = existing;
  }

  return toSubmissionResponse(task, false);
}

export async function getGenerationTaskStatuses(input: {
  userId: string;
  taskIds: string[];
  includeQueueMetadata?: boolean;
}) {
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        inArray(generationTasks.id, input.taskIds),
        isNull(generationTasks.deletedAt),
      ),
    )
    .orderBy(
      asc(generationTasks.priority),
      asc(generationTasks.createdAt),
      asc(generationTasks.id),
    );

  if (input.includeQueueMetadata === false) {
    return tasks.map((task) => toSummary(task));
  }

  return addQueueMetadata(tasks);
}

export async function browseGenerationTasks(input: {
  userId: string;
  projectId: string;
  size: number;
  cursor: string | null;
}) {
  const conditions = [
    eq(generationTasks.userId, input.userId),
    eq(generationTasks.projectId, input.projectId),
    isNull(generationTasks.deletedAt),
  ];

  if (input.cursor) {
    const separatorIndex = input.cursor.indexOf("|");
    if (separatorIndex > 0) {
      const cursorUpdatedAt = input.cursor.slice(0, separatorIndex);
      const cursorId = input.cursor.slice(separatorIndex + 1);
      // (updatedAt, id) < (cursorUpdatedAt, cursorId) in DESC order
      conditions.push(
        sql`(${generationTasks.updatedAt}, ${generationTasks.id}) < (${cursorUpdatedAt}::timestamptz, ${cursorId}::uuid)`,
      );
    }
  }

  // Fetch one extra to determine if there's a next page
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(and(...conditions))
    .orderBy(desc(generationTasks.updatedAt), desc(generationTasks.id))
    .limit(input.size + 1);

  const hasMore = tasks.length > input.size;
  const pageTasks = hasMore ? tasks.slice(0, input.size) : tasks;

  const enriched = await addQueueMetadata(pageTasks);

  const lastTask = pageTasks[pageTasks.length - 1];
  const nextCursor =
    hasMore && lastTask ? `${lastTask.updatedAt.toISOString()}|${lastTask.id}` : null;

  return { tasks: enriched, nextCursor };
}

export async function deleteGenerationTasks(input: { userId: string; taskIds: string[] }) {
  if (input.taskIds.length === 0) {
    return [];
  }

  const now = new Date();
  const rows = await db
    .update(generationTasks)
    .set({
      deletedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        inArray(generationTasks.id, input.taskIds),
        inArray(generationTasks.status, ["succeeded", "failed", "cancelled"]),
        isNull(generationTasks.deletedAt),
      ),
    )
    .returning({ id: generationTasks.id });

  return rows.map((row) => row.id);
}

export async function cancelGenerationTasks(input: { userId: string; taskIds: string[] }) {
  if (input.taskIds.length === 0) {
    return [];
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    const updatedTasks = await tx
      .update(generationTasks)
      .set({
        status: "cancelled",
        finishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          inArray(generationTasks.id, input.taskIds),
          or(
            eq(generationTasks.status, "queued"),
            and(
              eq(generationTasks.status, "running"),
              lte(
                generationTasks.startedAt,
                new Date(now.getTime() - RUNNING_TASK_CANCEL_AFTER_MS),
              ),
            ),
          ),
        ),
      )
      .returning()
      .then((rows) =>
        rows.sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime()),
      );

    const refundedTaskIds = new Set<string>();
    for (const task of updatedTasks) {
      if (task.creditsReservationStatus === "reserved") {
        if (task.creditsReserved > 0) {
          // refundCredits owns the status flip from 'reserved' → 'refunded'.
          const refund = await refundCredits(
            {
              taskId: task.id,
              refundType: getLayerizeBillingFromPayload(task.requestPayload)
                ? "decompose_refund"
                : getRefundCreditRecordTypeForTaskType(task.type),
              refundReason: "task_cancelled",
            },
            tx,
          );
          if (refund) {
            refundedTaskIds.add(task.id);
          }
        } else {
          await tx
            .update(generationTasks)
            .set({ creditsReservationStatus: "refunded" })
            .where(eq(generationTasks.id, task.id));
          refundedTaskIds.add(task.id);
        }
      }
      await reconcileAgentGenerationTaskOutcomeTx(tx, task.id);
    }
    return updatedTasks.map((task) =>
      toSummary(
        refundedTaskIds.has(task.id) ? { ...task, creditsReservationStatus: "refunded" } : task,
      ),
    );
  });
}

import { randomUUID } from "node:crypto";
import {
  type DecomposeImageRequest,
  type EditVideo,
  type GenerateVideo,
  type GenerationTaskMetadata,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  quoteExpandCredits,
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteUpscaleCredits,
  quoteVideoCredits,
  quoteVideoEditCredits,
} from "@repo/shared";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { generationTasks } from "../db/schema";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";
import { refundCredits } from "./credits-service";
import {
  type ExpandImageTaskRequest,
  type GenerateImageTaskRequest,
  type RemoveBackgroundTaskRequest,
  type UpscaleImageTaskRequest,
  buildRequestPayload,
  getCreditRecordType,
  getCreditRecordTypeForTaskType,
  getCreditsToReserve,
  getDbTaskType,
  getProviderModel,
  getRefundCreditRecordTypeForTaskType,
  probeImageDimensions,
} from "./generation-task-pricing";
import { addQueueMetadata, toSummary } from "./generation-task-queue-metadata";
import {
  GenerationTaskSubmissionError,
  assertCanExecuteGenerationTaskProvider,
  assertCanUseGenerationTaskModel,
  assertProjectAccessTx,
  getActiveTaskCountTx,
  getGenerationPlanEntitlementsTx,
  reserveCreditsForTaskTx,
} from "./generation-task-service-helpers";
import {
  type ProviderAvailabilityService,
  getGenerationTaskProvider,
} from "./image-provider-routing";

export {
  BACKEND_ACTIVE_TASK_LIMIT,
  GenerationTaskSubmissionError,
} from "./generation-task-service-helpers";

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
  | SubmitTaskCommon<"image_decompose", DecomposeImageRequest>;

function formatActiveTaskLimitMessage(limit: number) {
  const label = limit === 1 ? "task" : "tasks";
  return `Your plan allows ${limit} active generation ${label}. Queued and running generations both count. Wait for one to finish or upgrade your plan.`;
}

export async function submitGenerationTask(
  input: SubmitGenerationTaskInput,
  options?: { taskId?: string },
) {
  const creditsToReserve = await getCreditsToReserve(input);
  const providerModel = getProviderModel(input);
  const { provider, registeredProvider } = getGenerationTaskProvider({
    taskType: input.type,
    providerModel,
    request: input.type === "image_generate" ? input.request : undefined,
  });
  const creditRecordType = getCreditRecordType(input.type);
  const dbTaskType = getDbTaskType(input.type);
  const requestPayload = buildRequestPayload(input);
  const taskId = options?.taskId ?? randomUUID();
  assertCanExecuteGenerationTaskProvider(input.aiService, {
    provider,
    registeredProvider,
    providerModel,
  });

  const task = await db.transaction(async (tx) => {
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

    if (activeTaskCount >= activeTaskLimit) {
      throw new GenerationTaskSubmissionError(
        formatActiveTaskLimitMessage(activeTaskLimit),
        429,
        "LIMIT_REACHED",
      );
    }

    await tx.insert(generationTasks).values({
      id: taskId,
      projectId: input.projectId,
      userId: input.userId,
      type: dbTaskType,
      source: input.source ?? "ui",
      status: "queued",
      priority: plan.entitlements.queuePriority,
      requestPayload: requestPayload as Record<string, unknown>,
      provider,
      providerModel,
    });

    try {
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
        },
      });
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

    const [taskRecord] = await tx
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, taskId));

    return taskRecord;
  });

  const [taskWithQueueMetadata] = await addQueueMetadata([task]);
  return taskWithQueueMetadata;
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
          eq(generationTasks.status, "queued"),
        ),
      )
      .returning()
      .then((rows) =>
        rows.sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime()),
      );

    const refundedTaskIds = new Set<string>();
    for (const task of updatedTasks) {
      if (task.creditsReservationStatus === "reserved" && task.creditsReserved > 0) {
        // refundCredits owns the status flip from 'reserved' → 'refunded'.
        const refund = await refundCredits(
          {
            taskId: task.id,
            refundType: getRefundCreditRecordTypeForTaskType(task.type),
            refundReason: "task_cancelled",
          },
          tx,
        );
        if (refund) {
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

export async function retryGenerationTasks(input: {
  userId: string;
  taskIds: string[];
  aiService: ProviderAvailabilityService;
}) {
  if (input.taskIds.length === 0) {
    return [];
  }

  const insertedTasks = await db.transaction(async (tx) => {
    const plan = await getGenerationPlanEntitlementsTx(tx, input.userId);

    const tasksToRetry = await tx
      .select()
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          inArray(generationTasks.id, input.taskIds),
          eq(generationTasks.status, "failed"),
        ),
      )
      .orderBy(
        asc(generationTasks.priority),
        asc(generationTasks.createdAt),
        asc(generationTasks.id),
      );

    if (tasksToRetry.length === 0) {
      return [];
    }

    const activeTaskCount = await getActiveTaskCountTx(tx, input.userId);
    const activeTaskLimit = plan.entitlements.maxActiveGenerationTasks;
    if (activeTaskCount + tasksToRetry.length > activeTaskLimit) {
      throw new GenerationTaskSubmissionError(
        formatActiveTaskLimitMessage(activeTaskLimit),
        429,
        "LIMIT_REACHED",
      );
    }

    const retriedTasks: Array<typeof generationTasks.$inferSelect> = [];

    for (const task of tasksToRetry) {
      if (task.projectId) {
        await assertProjectAccessTx(tx, {
          projectId: task.projectId,
          userId: input.userId,
        });
      }

      const imageRequest = (() => {
        if (task.type !== "image_generate") return undefined;
        const tagged = extractImageTaskPayload(task.requestPayload);
        return tagged.operation === "generate" ? tagged.payload : undefined;
      })();
      const { provider, registeredProvider } = getGenerationTaskProvider({
        taskType: task.type,
        providerModel: task.providerModel,
        request: imageRequest,
      });

      assertCanExecuteGenerationTaskProvider(input.aiService, {
        provider,
        registeredProvider,
        providerModel: task.providerModel,
      });
      assertCanUseGenerationTaskModel({
        effectiveTier: plan.effectiveTier,
        providerModel: task.providerModel,
      });

      const taskId = randomUUID();
      let creditsToReserve: number;

      if (task.type === "video_generate") {
        const videoRequest = extractVideoTaskPayload(task.requestPayload).payload;
        creditsToReserve = quoteVideoCredits({
          modelId: videoRequest.model,
          duration: videoRequest.duration,
          resolution: videoRequest.resolution,
        }).finalCredits;
      } else if (task.type === "video_edit") {
        const videoRequest = task.requestPayload as EditVideo;
        creditsToReserve = quoteVideoEditCredits({
          duration: videoRequest.inputDuration,
          resolution: videoRequest.resolution,
        }).finalCredits;
      } else {
        // image_generate — tagged union (new) or legacy flat GenerateImage.
        const tagged = extractImageTaskPayload(task.requestPayload);
        if (tagged.operation === "generate") {
          creditsToReserve = quoteImageCredits({
            modelId: tagged.payload.model,
            imageSize: tagged.payload.imageSize,
            numberOfImages: tagged.payload.numberOfImages,
            quality: tagged.payload.quality,
            aspectRatio: tagged.payload.aspectRatio,
            width: tagged.payload.width,
            height: tagged.payload.height,
          }).finalCredits;
        } else if (tagged.operation === "upscale") {
          const dims = await probeImageDimensions(tagged.payload.imageData);
          creditsToReserve = quoteUpscaleCredits({
            inputWidth: dims.width,
            inputHeight: dims.height,
            factor: tagged.payload.upscaleFactor,
          }).finalCredits;
        } else if (tagged.operation === "decompose") {
          // Decompose is priced like a generic image-edit op, same formula
          // getCreditsToReserve() uses on first submission.
          creditsToReserve = quoteFixedOperationCredits("image-edit").finalCredits;
        } else if (tagged.operation === "expand") {
          creditsToReserve = quoteExpandCredits({
            targetWidth: tagged.payload.targetWidth,
            targetHeight: tagged.payload.targetHeight,
          }).finalCredits;
        } else {
          creditsToReserve = quoteFixedOperationCredits("background-remove").finalCredits;
        }
      }

      const [insertedTask] = await tx
        .insert(generationTasks)
        .values({
          id: taskId,
          projectId: task.projectId,
          userId: input.userId,
          type: task.type,
          source: task.source,
          status: "queued",
          priority: plan.entitlements.queuePriority,
          requestPayload: task.requestPayload,
          provider,
          providerModel: task.providerModel,
        })
        .returning();

      try {
        await reserveCreditsForTaskTx(tx, {
          userId: input.userId,
          taskId,
          amount: creditsToReserve,
          type: getCreditRecordTypeForTaskType(task.type),
          metadata: {
            ...(task.projectId ? { projectId: task.projectId } : {}),
            taskType: task.type,
            provider,
            providerModel: task.providerModel,
          },
        });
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

      const [reservedTask] = await tx
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.id, insertedTask.id));

      retriedTasks.push(reservedTask ?? insertedTask);
    }

    return retriedTasks;
  });

  return addQueueMetadata(insertedTasks);
}

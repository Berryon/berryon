import { randomUUID } from "node:crypto";
import {
  type CreditRecordType,
  type DecomposeImageRequest,
  type EditVideo,
  type GenerateImage,
  type GenerateVideo,
  type RemoveBackgroundImage,
  type UpscaleImage,
  extractImageTaskPayload,
  getProviderForModel,
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteUpscaleCredits,
  quoteVideoCredits,
  quoteVideoEditCredits,
} from "@repo/shared";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { db } from "../db";
import { generationTasks, projects } from "../db/schema";
import type { IAIService } from "../services/types";
import { type CreditExecutor, refundCredits, reserveCredits } from "./credits-service";
import {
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

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];

export const BACKEND_ACTIVE_TASK_LIMIT = 2;

type SubmitTaskCommon<T extends string, Request> = {
  type: T;
  userId: string;
  projectId: string;
  aiService: Pick<IAIService, "canExecuteModel">;
  request: Request;
  source?: "ui" | "agent";
};

type SubmitGenerationTaskInput =
  | SubmitTaskCommon<"image_generate", GenerateImage>
  | SubmitTaskCommon<"video_edit", EditVideo>
  | SubmitTaskCommon<"video_generate", GenerateVideo>
  | SubmitTaskCommon<"image_upscale", UpscaleImage>
  | SubmitTaskCommon<"image_background_remove", RemoveBackgroundImage>
  | SubmitTaskCommon<"image_decompose", DecomposeImageRequest>;

interface SubmitGenerationTaskOptions {
  taskId?: string;
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class GenerationTaskSubmissionError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
  ) {
    super(message);
    this.name = "GenerationTaskSubmissionError";
  }
}

async function assertProjectAccessTx(
  tx: DbTransaction,
  params: {
    projectId: string;
    userId: string;
  },
) {
  const [project] = await tx
    .select({ id: projects.id, userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.id, params.projectId), isNull(projects.deletedAt)));

  if (!project) {
    throw new GenerationTaskSubmissionError("Project not found", 404, "NOT_FOUND");
  }

  if (project.userId !== params.userId) {
    throw new GenerationTaskSubmissionError(
      "You don't have access to this project",
      403,
      "FORBIDDEN",
    );
  }
}

async function getActiveTaskCountTx(tx: DbTransaction, userId: string) {
  const [{ value: activeTaskCount }] = await tx
    .select({ value: count() })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        inArray(generationTasks.status, ACTIVE_TASK_STATUSES),
      ),
    );

  return activeTaskCount;
}

async function reserveCreditsForTaskTx(
  tx: CreditExecutor,
  params: {
    userId: string;
    taskId: string;
    amount: number;
    type: CreditRecordType;
    metadata?: Record<string, unknown>;
  },
) {
  return reserveCredits(
    {
      userId: params.userId,
      amount: params.amount,
      type: params.type,
      taskId: params.taskId,
      metadata: params.metadata,
    },
    tx,
  );
}

export async function submitGenerationTask(
  input: SubmitGenerationTaskInput,
  options?: SubmitGenerationTaskOptions,
) {
  const creditsToReserve = await getCreditsToReserve(input);
  const providerModel = getProviderModel(input);
  // upscale/bg_remove/decompose providerModel IDs (seedvr, bria,
  // qwen-image-layered) aren't in the model registry — hardcode fal for them;
  // only user-chosen generate/video models go through getProviderForModel.
  // Decompose's underlying model runs on Replicate, but the fal-task-runner
  // owns the dispatch pipeline (mirroring upscale/bg-remove ownership).
  const provider =
    input.type === "image_upscale" ||
    input.type === "image_background_remove" ||
    input.type === "image_decompose"
      ? "fal"
      : getProviderForModel(providerModel);
  const creditRecordType = getCreditRecordType(input.type);
  const dbTaskType = getDbTaskType(input.type);
  const requestPayload = buildRequestPayload(input);
  const taskId = options?.taskId ?? randomUUID();

  if (!input.aiService.canExecuteModel(providerModel)) {
    throw new GenerationTaskSubmissionError(
      `Model ${providerModel} is not available with the current provider configuration`,
      503,
      "MODEL_PROVIDER_UNAVAILABLE",
    );
  }

  const task = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM "user" WHERE id = ${input.userId} FOR UPDATE`);

    await assertProjectAccessTx(tx, {
      projectId: input.projectId,
      userId: input.userId,
    });

    const activeTaskCount = await getActiveTaskCountTx(tx, input.userId);

    if (activeTaskCount >= BACKEND_ACTIVE_TASK_LIMIT) {
      throw new GenerationTaskSubmissionError(
        `You already have ${BACKEND_ACTIVE_TASK_LIMIT} active generation tasks`,
        429,
        "ACTIVE_TASK_LIMIT",
      );
    }

    try {
      await reserveCreditsForTaskTx(tx, {
        userId: input.userId,
        taskId,
        amount: creditsToReserve,
        type: creditRecordType,
        metadata: {
          projectId: input.projectId,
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
      .insert(generationTasks)
      .values({
        id: taskId,
        projectId: input.projectId,
        userId: input.userId,
        type: dbTaskType,
        source: input.source ?? "ui",
        status: "queued",
        priority: 0,
        requestPayload: requestPayload as Record<string, unknown>,
        provider,
        providerModel,
        creditsReserved: creditsToReserve,
        creditsReservationStatus: "reserved",
      })
      .returning();

    return taskRecord;
  });

  const [taskWithQueueMetadata] = await addQueueMetadata([task]);
  return taskWithQueueMetadata;
}

export async function getGenerationTaskStatuses(input: { userId: string; taskIds: string[] }) {
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(
      and(eq(generationTasks.userId, input.userId), inArray(generationTasks.id, input.taskIds)),
    )
    .orderBy(
      asc(generationTasks.priority),
      asc(generationTasks.createdAt),
      asc(generationTasks.id),
    );

  return addQueueMetadata(tasks);
}

/**
 * Cursor-paginated browse of all tasks for a project, ordered by updatedAt DESC, id DESC.
 * Returns { tasks, nextCursor } where nextCursor is null when there are no more pages.
 */
export async function browseGenerationTasks(input: {
  userId: string;
  projectId: string;
  size: number;
  cursor: string | null;
}) {
  const conditions = [
    eq(generationTasks.userId, input.userId),
    eq(generationTasks.projectId, input.projectId),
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
  aiService: Pick<IAIService, "canExecuteModel">;
}) {
  if (input.taskIds.length === 0) {
    return [];
  }

  const insertedTasks = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM "user" WHERE id = ${input.userId} FOR UPDATE`);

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
    if (activeTaskCount + tasksToRetry.length > BACKEND_ACTIVE_TASK_LIMIT) {
      throw new GenerationTaskSubmissionError(
        `You already have ${BACKEND_ACTIVE_TASK_LIMIT} active generation tasks`,
        429,
        "ACTIVE_TASK_LIMIT",
      );
    }

    const retriedTasks: Array<typeof generationTasks.$inferSelect> = [];

    for (const task of tasksToRetry) {
      await assertProjectAccessTx(tx, {
        projectId: task.projectId,
        userId: input.userId,
      });

      if (!input.aiService.canExecuteModel(task.providerModel)) {
        throw new GenerationTaskSubmissionError(
          `Model ${task.providerModel} is not available with the current provider configuration`,
          503,
          "MODEL_PROVIDER_UNAVAILABLE",
        );
      }

      const taskId = randomUUID();
      let creditsToReserve: number;

      if (task.type === "video_generate") {
        const videoRequest = task.requestPayload as GenerateVideo;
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
          // Decompose is priced like a generic image-edit op (8 credits), same
          // formula getCreditsToReserve() uses on first submission.
          creditsToReserve = quoteFixedOperationCredits("image-edit").finalCredits;
        } else {
          creditsToReserve = quoteFixedOperationCredits("background-remove").finalCredits;
        }
      }

      try {
        await reserveCreditsForTaskTx(tx, {
          userId: input.userId,
          taskId,
          amount: creditsToReserve,
          type: getCreditRecordTypeForTaskType(task.type),
          metadata: {
            projectId: task.projectId,
            taskType: task.type,
            provider: task.provider,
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

      const [insertedTask] = await tx
        .insert(generationTasks)
        .values({
          id: taskId,
          projectId: task.projectId,
          userId: input.userId,
          type: task.type,
          status: "queued",
          priority: task.priority,
          requestPayload: task.requestPayload,
          provider: task.provider,
          providerModel: task.providerModel,
          creditsReserved: creditsToReserve,
          creditsReservationStatus: "reserved",
        })
        .returning();

      retriedTasks.push(insertedTask);
    }

    return retriedTasks;
  });

  return addQueueMetadata(insertedTasks);
}

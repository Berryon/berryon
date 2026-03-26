import { randomUUID } from "node:crypto";
import {
  type CreditRecordType,
  type GenerateImage,
  type GenerateVideo,
  getProviderForModel,
  quoteImageCredits,
  quoteVideoCredits,
} from "@repo/shared";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { db } from "../db";
import { generationTasks, projects } from "../db/schema";
import type { IAIService } from "../services/types";
import { addCredits, deductCredits } from "./credits-service";
import { addQueueMetadata, toSummary } from "./generation-task-queue-metadata";
import { attachResultUrls } from "./generation-task-result-urls";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];
const TERMINAL_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "succeeded",
  "failed",
  "cancelled",
];

export const BACKEND_ACTIVE_TASK_LIMIT = 5;

type SubmitGenerationTaskInput =
  | {
      type: "image_generate";
      userId: string;
      projectId: string;
      aiService: Pick<IAIService, "canExecuteModel">;
      request: GenerateImage;
    }
  | {
      type: "video_generate";
      userId: string;
      projectId: string;
      aiService: Pick<IAIService, "canExecuteModel">;
      request: GenerateVideo;
    };

interface SubmitGenerationTaskOptions {
  taskId?: string;
}

type DeductTx = NonNullable<Parameters<typeof deductCredits>[4]>;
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

function getCreditRecordType(type: SubmitGenerationTaskInput["type"]): CreditRecordType {
  return type === "image_generate" ? "generation" : "video";
}

function getCreditRecordTypeForTaskType(
  type: (typeof generationTasks.$inferSelect)["type"],
): CreditRecordType {
  return type === "image_generate" ? "generation" : "video";
}

function getCreditsToReserve(input: SubmitGenerationTaskInput): number {
  if (input.type === "image_generate") {
    return quoteImageCredits({
      modelId: input.request.model,
      imageSize: input.request.imageSize,
      numberOfImages: input.request.numberOfImages,
    }).finalCredits;
  }

  return quoteVideoCredits({
    modelId: input.request.model,
    duration: input.request.duration,
  }).finalCredits;
}

function getProviderModel(input: SubmitGenerationTaskInput): string {
  return input.request.model;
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
  tx: DeductTx,
  params: {
    userId: string;
    taskId: string;
    amount: number;
    type: CreditRecordType;
    metadata?: Record<string, unknown>;
  },
) {
  return deductCredits(
    params.userId,
    params.amount,
    params.type,
    {
      ...(params.metadata ?? {}),
      taskId: params.taskId,
      creditsReservationStatus: "reserved",
    },
    tx,
  );
}

export async function submitGenerationTask(
  input: SubmitGenerationTaskInput,
  options?: SubmitGenerationTaskOptions,
) {
  const creditsToReserve = getCreditsToReserve(input);
  const providerModel = getProviderModel(input);
  const provider = getProviderForModel(providerModel);
  const creditRecordType = getCreditRecordType(input.type);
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
        type: input.type,
        status: "queued",
        priority: 0,
        requestPayload: input.request,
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

export async function listGenerationTasks(input: {
  userId: string;
  projectId: string;
}) {
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        eq(generationTasks.projectId, input.projectId),
        inArray(generationTasks.status, ACTIVE_TASK_STATUSES),
      ),
    )
    .orderBy(
      asc(generationTasks.priority),
      asc(generationTasks.createdAt),
      asc(generationTasks.id),
    );

  return addQueueMetadata(tasks);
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

  const tasksWithUrls = await attachResultUrls(tasks);
  const summaries = await addQueueMetadata(tasks);

  return summaries.map((summary, index) => ({
    ...summary,
    resultUrl: tasksWithUrls[index]?.resultUrl ?? null,
  }));
}

export async function getGenerationTaskHistory(input: {
  userId: string;
  projectId: string;
  limit: number;
}) {
  const tasks = await db
    .select()
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, input.userId),
        eq(generationTasks.projectId, input.projectId),
        inArray(generationTasks.status, TERMINAL_TASK_STATUSES),
      ),
    )
    .orderBy(
      desc(generationTasks.finishedAt),
      desc(generationTasks.updatedAt),
      desc(generationTasks.id),
    )
    .limit(input.limit);

  const tasksWithUrls = await attachResultUrls(tasks);
  return tasksWithUrls.map(({ task, resultUrl }) => toSummary(task, undefined, resultUrl));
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
        creditsReservationStatus: sql`CASE
          WHEN ${generationTasks.creditsReservationStatus} = 'reserved'
            THEN 'refunded'::generation_task_credits_reservation_status
          ELSE ${generationTasks.creditsReservationStatus}
        END`,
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

    for (const task of updatedTasks) {
      if (task.creditsReservationStatus === "refunded" && task.creditsReserved > 0) {
        await addCredits(
          task.userId,
          task.creditsReserved,
          getCreditRecordTypeForTaskType(task.type),
          {
            taskId: task.id,
            creditsReservationStatus: "refunded",
            refundReason: "task_cancelled",
          },
          tx,
        );
      }
    }

    return updatedTasks.map((task) => toSummary(task));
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
      const creditsToReserve =
        task.type === "image_generate"
          ? quoteImageCredits({
              modelId: (task.requestPayload as GenerateImage).model,
              imageSize: (task.requestPayload as GenerateImage).imageSize,
              numberOfImages: (task.requestPayload as GenerateImage).numberOfImages,
            }).finalCredits
          : quoteVideoCredits({
              modelId: (task.requestPayload as GenerateVideo).model,
              duration: (task.requestPayload as GenerateVideo).duration,
            }).finalCredits;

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

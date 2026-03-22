import {
  calculateImageCredits,
  type CreditRecordType,
  type GenerateImage,
  type GenerateVideo,
  generationTaskSummarySchema,
  getProviderForModel,
  getVideoModelConfig,
} from "@repo/shared";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { generationTasks, projects } from "../db/schema";
import { deductCredits } from "./credits-service";
import type { IAIService } from "../services/types";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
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

function getCreditsToReserve(input: SubmitGenerationTaskInput): number {
  if (input.type === "image_generate") {
    return calculateImageCredits(
      input.request.model,
      input.request.imageSize,
      input.request.numberOfImages,
    );
  }

  return getVideoModelConfig(input.request.model).credits;
}

function getProviderModel(input: SubmitGenerationTaskInput): string {
  return input.request.model;
}

function toSummary(task: typeof generationTasks.$inferSelect) {
  return generationTaskSummarySchema.parse({
    id: task.id,
    projectId: task.projectId,
    userId: task.userId,
    type: task.type,
    status: task.status,
    priority: task.priority,
    requestPayload: task.requestPayload,
    provider: task.provider,
    providerModel: task.providerModel,
    providerTaskId: task.providerTaskId,
    creditsReserved: task.creditsReserved,
    creditsReservationStatus: task.creditsReservationStatus,
    errorCode: task.errorCode,
    errorMessage: task.errorMessage,
    attemptCount: task.attemptCount,
    queuePosition: null,
    etaSeconds: null,
    resultImageId: task.resultImageId,
    resultVideoId: task.resultVideoId,
    startedAt: task.startedAt?.toISOString() ?? null,
    finishedAt: task.finishedAt?.toISOString() ?? null,
    heartbeatAt: task.heartbeatAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  });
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

    const [project] = await tx
      .select({ id: projects.id, userId: projects.userId })
      .from(projects)
      .where(and(eq(projects.id, input.projectId), isNull(projects.deletedAt)));

    if (!project) {
      throw new GenerationTaskSubmissionError("Project not found", 404, "NOT_FOUND");
    }

    if (project.userId !== input.userId) {
      throw new GenerationTaskSubmissionError(
        "You don't have access to this project",
        403,
        "FORBIDDEN",
      );
    }

    const [{ value: activeTaskCount }] = await tx
      .select({ value: count() })
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, input.userId),
          inArray(generationTasks.status, ACTIVE_TASK_STATUSES),
        ),
      );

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

  return toSummary(task);
}

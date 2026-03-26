import { z } from "zod";

export const generationTaskTypeSchema = z.enum(["image_generate", "video_generate"]);
export type GenerationTaskType = z.infer<typeof generationTaskTypeSchema>;

export const generationTaskStatusSchema = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);
export type GenerationTaskStatus = z.infer<typeof generationTaskStatusSchema>;

export const generationTaskCreditsReservationStatusSchema = z.enum([
  "pending",
  "reserved",
  "consumed",
  "refunded",
  "failed",
]);
export type GenerationTaskCreditsReservationStatus = z.infer<
  typeof generationTaskCreditsReservationStatusSchema
>;

export const generationTaskRequestPayloadSchema = z.record(z.unknown());
export type GenerationTaskRequestPayload = z.infer<typeof generationTaskRequestPayloadSchema>;

const generationTaskIdsSchema = z.array(z.string().uuid()).min(1).max(100);
const generationTaskHistoryLimitSchema = z.number().int().positive().max(50).default(20);

export const submitGenerationTaskSchema = z.object({
  projectId: z.string().uuid(),
  type: generationTaskTypeSchema,
  requestPayload: generationTaskRequestPayloadSchema,
  provider: z.string().min(1),
  providerModel: z.string().min(1),
  priority: z.number().int().default(0),
});

export type SubmitGenerationTask = z.infer<typeof submitGenerationTaskSchema>;

export const listGenerationTasksSchema = z
  .object({
    projectId: z.string().uuid(),
  })
  .strict();

export type ListGenerationTasks = z.infer<typeof listGenerationTasksSchema>;

export const historyGenerationTasksSchema = z
  .object({
    projectId: z.string().uuid(),
    limit: generationTaskHistoryLimitSchema,
  })
  .strict();

export type HistoryGenerationTasks = z.infer<typeof historyGenerationTasksSchema>;

export const statusGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
});

export type StatusGenerationTasks = z.infer<typeof statusGenerationTasksSchema>;

export const cancelGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
});

export type CancelGenerationTasks = z.infer<typeof cancelGenerationTasksSchema>;

export const retryGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
});

export type RetryGenerationTasks = z.infer<typeof retryGenerationTasksSchema>;

export const generationTaskSummarySchema = z
  .object({
    id: z.string().uuid(),
    projectId: z.string().uuid(),
    userId: z.string().min(1),
    type: generationTaskTypeSchema,
    status: generationTaskStatusSchema,
    priority: z.number().int(),
    requestPayload: generationTaskRequestPayloadSchema,
    provider: z.string().min(1),
    providerModel: z.string().min(1),
    providerTaskId: z.string().min(1).nullable(),
    creditsReserved: z.number().int(),
    creditsReservationStatus: generationTaskCreditsReservationStatusSchema,
    errorCode: z.string().min(1).nullable(),
    errorMessage: z.string().min(1).nullable(),
    attemptCount: z.number().int().nonnegative(),
    queuePosition: z.number().int().nonnegative().nullable(),
    etaSeconds: z.number().int().nonnegative().nullable(),
    resultImageId: z.string().uuid().nullable(),
    resultVideoId: z.string().uuid().nullable(),
    resultUrl: z.string().url().nullable(),
    startedAt: z.string().datetime({ offset: true }).nullable(),
    finishedAt: z.string().datetime({ offset: true }).nullable(),
    heartbeatAt: z.string().datetime({ offset: true }).nullable(),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .superRefine((value, ctx) => {
    if (value.resultImageId && value.resultVideoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A generation task can only link one result asset",
        path: ["resultImageId"],
      });
    }

    if (value.type === "image_generate" && value.resultVideoId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Image generation tasks cannot link a video result",
        path: ["resultVideoId"],
      });
    }

    if (value.type === "video_generate" && value.resultImageId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Video generation tasks cannot link an image result",
        path: ["resultImageId"],
      });
    }
  });

export type GenerationTaskSummary = z.infer<typeof generationTaskSummarySchema>;

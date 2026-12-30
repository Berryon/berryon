import { z } from "zod";
import { decomposeProcessingModeSchema } from "./decompose-image";
import { editableLayerSchema, editableVectorLayerSchema } from "./editable-layer";
import { generationTaskRequestPayloadSchema } from "./generation-task-payload";

export { generationTaskRequestPayloadSchema } from "./generation-task-payload";

export const generationTaskTypeSchema = z.enum(["image_generate", "video_generate", "video_edit"]);
export type GenerationTaskType = z.infer<typeof generationTaskTypeSchema>;

export const generationTaskStatusSchema = z.enum([
  // Legacy read compatibility only. New tasks must start at queued.
  "awaiting_submission",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
]);
export type GenerationTaskStatus = z.infer<typeof generationTaskStatusSchema>;

export const generationExecutionEngineSchema = z.enum(["legacy_worker", "cloudflare_workflow"]);
export type GenerationExecutionEngine = z.infer<typeof generationExecutionEngineSchema>;

export const generationExecutionPhaseSchema = z.enum([
  "dispatching",
  "waiting_lane",
  "submitting",
  "submission_unknown",
  "waiting_provider",
  "materializing",
  "finalizing",
]);
export type GenerationExecutionPhase = z.infer<typeof generationExecutionPhaseSchema>;

export const generationTaskReservationStatusSchema = z.enum([
  "pending",
  "reserved",
  "consumed",
  "refunded",
  "failed",
]);
export type GenerationTaskReservationStatus = z.infer<typeof generationTaskReservationStatusSchema>;

/** What a task reserved, returned and finally charged, in micro-USD. Null when unverified. */
export const taskChargeReceiptSchema = z.object({
  reservationStatus: generationTaskReservationStatusSchema,
  reservedMicroUsd: z.number().int().nonnegative().nullable(),
  refundedMicroUsd: z.number().int().nonnegative().nullable(),
  chargedMicroUsd: z.number().int().nonnegative().nullable(),
  requestedCount: z.number().int().positive().optional(),
  deliveredCount: z.number().int().positive().optional(),
});
export type TaskChargeReceipt = z.infer<typeof taskChargeReceiptSchema>;

export type GenerationTaskRequestPayload = z.infer<typeof generationTaskRequestPayloadSchema>;

export const layerMetadataSchema = z.object({
  layerType: z.enum(["background", "subject"]),
  layerIndex: z.number().int().min(0),
  decompositionStrategy: z
    .enum([
      "nano-banana-3",
      "nb3-editable-svg",
      "seedream-layerize",
      "qwen-layered",
      "layerd",
      "gpt-reconstruction",
      "bria-ad-delayer",
    ])
    .optional(),
  processingMode: decomposeProcessingModeSchema.optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  editable: editableLayerSchema.optional(),
  imageStyle: editableVectorLayerSchema.optional(),
  hidden: z.boolean().optional(),
  zOrder: z.number().finite().optional(),
  pairId: z.string().max(200).optional(),
  imageFit: z
    .object({
      fit: z.enum(["cover", "contain"]),
      positionX: z.enum(["left", "center", "right"]).default("center"),
      positionY: z.enum(["top", "center", "bottom"]).default("center"),
    })
    .optional(),
  layoutBounds: z
    .object({
      x: z.number().finite().min(-16384).max(32768),
      y: z.number().finite().min(-16384).max(32768),
      width: z.number().finite().positive().max(16384),
      height: z.number().finite().positive().max(16384),
    })
    .optional(),
  textMode: z.enum(["svg", "font"]).optional(),
  canvasSize: z
    .object({
      width: z.number().int().min(1).max(16384),
      height: z.number().int().min(1).max(16384),
    })
    .optional(),
  bbox: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    w: z.number().min(0).max(1),
    h: z.number().min(0).max(1),
  }),
  quality: z
    .object({
      /** Visible alpha pixels divided by the cropped layer rectangle. */
      alphaCoverage: z.number().min(0).max(1),
      /** Cropped layer rectangle divided by the source canvas. */
      bboxArea: z.number().min(0).max(1),
    })
    .optional(),
});
export type LayerMetadata = z.infer<typeof layerMetadataSchema>;

export const generationTaskResultSchema = z.object({
  mediaId: z.guid(),
  url: z.string().url(),
  mediaType: z.enum(["image", "video"]),
  mimeType: z.string().min(1).max(120).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  // Still image for thumbnails. Images reuse `url`; videos only set it once a cover exists.
  coverUrl: z.string().url().nullable().optional(),
  // Object keys are the durable form; the API resolves them to absolute URLs on read.
  key: z.string().min(1).optional(),
  coverKey: z.string().min(1).optional(),
  layerMetadata: layerMetadataSchema.optional(),
  compositionBaseUrl: z.url().optional(),
});

export type GenerationTaskResult = z.infer<typeof generationTaskResultSchema>;

const generationTaskIdsSchema = z.array(z.guid()).min(1).max(100);

export const submitGenerationTaskSchema = z.object({
  projectId: z.guid(),
  type: generationTaskTypeSchema,
  requestPayload: generationTaskRequestPayloadSchema,
  provider: z.string().min(1),
  providerModel: z.string().min(1),
  priority: z.number().int().default(0),
});

export type SubmitGenerationTask = z.infer<typeof submitGenerationTaskSchema>;

const browseCursorTimestampSchema = z.string().datetime();
const browseCursorIdSchema = z.guid();
const browseGenerationTasksCursorSchema = z.string().refine((cursor) => {
  const separatorIndex = cursor.indexOf("|");
  if (separatorIndex <= 0) {
    return false;
  }
  return (
    browseCursorTimestampSchema.safeParse(cursor.slice(0, separatorIndex)).success &&
    browseCursorIdSchema.safeParse(cursor.slice(separatorIndex + 1)).success
  );
}, "Invalid cursor");

export const browseGenerationTasksSchema = z.object({
  projectId: z.guid(),
  size: z.number().int().positive().max(50).default(20),
  cursor: browseGenerationTasksCursorSchema.nullable().default(null),
  orderBy: z.enum(["updatedAt", "createdAt"]).default("updatedAt"),
  directGenerationsOnly: z.boolean().default(false),
  unappliedAgentDecompositions: z.boolean().optional(),
});

export type BrowseGenerationTasks = z.infer<typeof browseGenerationTasksSchema>;

export const statusGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
  includePayload: z.boolean().default(false),
});

export type StatusGenerationTasks = z.infer<typeof statusGenerationTasksSchema>;

export const marketingToolHistorySchema = z.object({
  toolSlug: z.string().trim().min(1).max(100).optional(),
  limit: z.number().int().min(1).max(12).default(6),
  cursor: z.object({ createdAt: z.string().datetime(), id: z.string().uuid() }).nullish(),
});

export type MarketingToolHistory = z.infer<typeof marketingToolHistorySchema>;

export const cancelGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
});

export type CancelGenerationTasks = z.infer<typeof cancelGenerationTasksSchema>;

export const retryGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
  requestId: z.guid().optional(),
});

export type RetryGenerationTasks = z.infer<typeof retryGenerationTasksSchema>;

export const deleteGenerationTasksSchema = z.object({
  taskIds: generationTaskIdsSchema,
});

export type DeleteGenerationTasks = z.infer<typeof deleteGenerationTasksSchema>;

export const generationTaskSourceSchema = z.enum(["ui", "agent", "marketing_tool"]);
export type GenerationTaskSource = z.infer<typeof generationTaskSourceSchema>;

export const generationTaskSummarySchema = z.object({
  id: z.guid(),
  retryOfTaskId: z.guid().nullable().optional(),
  projectId: z.guid().nullable(),
  userId: z.string().min(1),
  type: generationTaskTypeSchema,
  source: generationTaskSourceSchema.default("ui"),
  status: generationTaskStatusSchema,
  priority: z.number().int(),
  requestPayload: generationTaskRequestPayloadSchema,
  provider: z.string().min(1),
  providerModel: z.string().min(1),
  providerTaskId: z.string().min(1).nullable(),
  providerRequestId: z.string().min(1).nullable(),
  chargeReceipt: taskChargeReceiptSchema.optional(),
  reservedMicroUsd: z.number().int(),
  chargedMicroUsd: z.number().int().nullable().optional(),
  reservationStatus: generationTaskReservationStatusSchema,
  errorCode: z.string().min(1).nullable(),
  errorMessage: z.string().min(1).nullable(),
  attemptCount: z.number().int().nonnegative(),
  executionEngine: generationExecutionEngineSchema.optional(),
  executionPhase: generationExecutionPhaseSchema.nullable().optional(),
  inputUploadPercent: z.number().int().min(0).max(100).nullable().optional(),
  stateVersion: z.number().int().nonnegative().optional(),
  cancellationRequestedAt: z.string().datetime({ offset: true }).nullable().optional(),
  queuePosition: z.number().int().nonnegative().nullable(),
  etaSeconds: z.number().int().nonnegative().nullable(),
  results: z.array(generationTaskResultSchema).nullable(),
  startedAt: z.string().datetime({ offset: true }).nullable(),
  finishedAt: z.string().datetime({ offset: true }).nullable(),
  heartbeatAt: z.string().datetime({ offset: true }).nullable(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});

export type GenerationTaskSummary = z.infer<typeof generationTaskSummarySchema>;

export const generationTaskStatusUpdateSchema = generationTaskSummarySchema
  .omit({
    requestPayload: true,
    cancellationRequestedAt: true,
    queuePosition: true,
    etaSeconds: true,
  })
  .extend({
    queuePosition: z.number().int().nonnegative().nullable().optional(),
    etaSeconds: z.number().int().nonnegative().nullable().optional(),
  });

export type GenerationTaskStatusUpdate = z.infer<typeof generationTaskStatusUpdateSchema>;

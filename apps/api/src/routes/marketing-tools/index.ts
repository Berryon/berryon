import { zValidator } from "@hono/zod-validator";
import {
  type AIModel,
  type AspectRatio,
  aiModelSchema,
  aspectRatioSchema,
  extractImageTaskPayload,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  type ImageQuality,
  imageBackgroundSchema,
  imageQualitySchema,
  imageSizeSchema,
  klingLongImageOptionsSchema,
  marketingToolHistorySchema,
  midjourneyOptionsSchema,
  nanoBanana3RequestIssue,
  thumbnailOptionsSchema,
  upscaleFactorSchema,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { aiImages, generationTasks } from "../../db/schema";
import { stripEmbeddedImageData } from "../../lib/generation-context-compiler";
import type { GenerateImageTaskRequest } from "../../lib/generation-task-pricing";
import {
  GenerationTaskSubmissionError,
  getGenerationTaskStatuses,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { defaultMarketingRatio } from "./style-generation";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema } from "../ai-images/helpers";
import { describeStudioGeneration } from "./generation-detail";
import {
  normalizeMarketingGenerationData,
  type ResolvedMarketingGenerationData,
} from "./generation-prompts";
import imageToPromptRoute from "./image-to-prompt";
import { finalizeMarketingImageRequest } from "./kling-long-image-request";
import layerizeMarketingToolRoute from "./layerize";
import {
  isImageGenerationMarketingTool,
  isSupportedMarketingTool,
  validateMarketingToolReferenceImages,
} from "./marketing-tool-policy";
import { serializeMarketingToolTask } from "./task-response";
import {
  marketingToolUploadRoute,
  validateMarketingToolImageUrl,
  validateMarketingToolUrls,
} from "./upload";

import marketingVideoRoute from "./video";

const UPSCALE_TOOL_SLUGS = new Set(["ai-image-upscaler"]);
const REMOVE_BACKGROUND_TOOL_SLUGS = new Set(["ai-background-remover"]);

const marketingToolImageUrlSchema = z
  .string()
  .url("Image must be uploaded before generation")
  .refine((value) => !value.trim().toLowerCase().startsWith("data:"), {
    message: "Image must be uploaded before generation",
  });

const generateMarketingToolSchema = z
  .object({
    ...generationApprovalSchema.shape,
    thumbnail: thumbnailOptionsSchema.optional(),
    toolSlug: z.string().min(1),
    promptSlug: z.string().trim().min(1).max(180).optional(),
    prompt: z.string().trim().min(1).max(6000).optional(),
    model: aiModelSchema.default("gpt-image-2.6-flare"),
    aspectRatio: aspectRatioSchema.optional(),
    imageSize: imageSizeSchema.default("1K"),
    numberOfImages: z.coerce.number().int().min(1).max(4).default(1),
    quality: imageQualitySchema.optional(),
    referenceImages: z.array(marketingToolImageUrlSchema).max(16).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    midjourneyOptions: midjourneyOptionsSchema.optional(),
    longImage: klingLongImageOptionsSchema.optional(),
    background: imageBackgroundSchema.optional(),
  })
  .transform((data) => ({
    ...data,
    aspectRatio: data.aspectRatio ?? defaultMarketingRatio(data.toolSlug),
  }));

type GenerateMarketingToolData = z.infer<typeof generateMarketingToolSchema>;

const upscaleMarketingToolSchema = z.object({
  ...generationApprovalSchema.shape,
  toolSlug: z.string().min(1),
  promptSlug: z.string().trim().min(1).max(180).optional(),
  imageUrl: marketingToolImageUrlSchema,
  upscaleFactor: upscaleFactorSchema.default("x2"),
});

const removeBackgroundMarketingToolSchema = z.object({
  ...generationApprovalSchema.shape,
  toolSlug: z.string().min(1),
  promptSlug: z.string().trim().min(1).max(180).optional(),
  imageUrl: marketingToolImageUrlSchema,
});

const statusMarketingToolSchema = z.object({
  taskIds: z.array(z.guid()).min(1).max(20),
});

const importMarketingToolMediaSchema = z.object({
  taskId: z.guid(),
  mediaId: z.guid(),
});

const continueMarketingToolSchema = z.object({
  taskId: z.guid(),
  mediaId: z.guid().optional(),
});

function getDefaultDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  return getDefaultGptImage2Dimensions(aspectRatio) ?? { width: 1024, height: 1024 };
}

function normalizeImageRequest(
  data: ResolvedMarketingGenerationData<GenerateMarketingToolData>,
): GenerateImageTaskRequest {
  const modelConfig = getImageModelConfig(data.model as AIModel);
  if (modelConfig.longImage) {
    if (!modelConfig.supportedSizes.includes(data.imageSize)) {
      throw new GenerationTaskSubmissionError(
        `Model ${modelConfig.name} does not support image size ${data.imageSize}`,
        400,
        "BAD_REQUEST",
      );
    }
    const finalized = finalizeMarketingImageRequest({
      aspectRatio: "1:1",
      imageSize: data.imageSize,
      longImage: data.longImage,
      model: data.model,
      numberOfImages: 1,
      prompt: data.prompt,
      referenceImages: data.referenceImages,
    });
    if (!finalized.ok) {
      throw new GenerationTaskSubmissionError(finalized.message, 400, "BAD_REQUEST");
    }
    return finalized.request;
  }
  const imageCount = data.numberOfImages || 1;
  const aspectRatio = data.aspectRatio;
  let width = data.width;
  let height = data.height;

  if (imageCount > modelConfig.maxImages) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} supports at most ${modelConfig.maxImages} images per request`,
      400,
      "BAD_REQUEST",
    );
  }

  const maxReferenceImages = Math.max(modelConfig.maxReferenceImages ?? 0, 3);
  if ((data.referenceImages?.length ?? 0) > maxReferenceImages) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} supports at most ${maxReferenceImages} reference images`,
      400,
      "BAD_REQUEST",
    );
  }

  if (!modelConfig.supportsN && !modelConfig.fixedOutputCount && imageCount > 1) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support batch generation`,
      400,
      "BAD_REQUEST",
    );
  }

  if (modelConfig.supportsCustomDimensions) {
    if (aspectRatio === "auto") {
      width = undefined;
      height = undefined;
    } else {
      const defaults = getDefaultDimensions(aspectRatio);
      width = width ?? defaults.width;
      height = height ?? defaults.height;
      const dimensionError = validateGptImage2Dimensions(width, height);
      if (dimensionError) {
        throw new GenerationTaskSubmissionError(dimensionError, 400, "BAD_REQUEST");
      }
    }
  } else {
    if (!modelConfig.supportedSizes.includes(data.imageSize)) {
      throw new GenerationTaskSubmissionError(
        `Model ${modelConfig.name} does not support image size ${data.imageSize}`,
        400,
        "BAD_REQUEST",
      );
    }
    if (!modelConfig.supportedAspectRatios.includes(aspectRatio)) {
      throw new GenerationTaskSubmissionError(
        `Model ${modelConfig.name} does not support aspect ratio ${aspectRatio}`,
        400,
        "BAD_REQUEST",
      );
    }
  }

  const quality: ImageQuality | undefined = modelConfig.supportsQuality
    ? (data.quality ?? "medium")
    : undefined;
  if (data.background !== undefined && !modelConfig.supportsBackground) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support background transparency mode`,
      400,
      "BAD_REQUEST",
    );
  }
  const nanoBanana3Issue = nanoBanana3RequestIssue({
    model: data.model,
    imageSize: data.imageSize,
    numberOfImages: imageCount,
    background: data.background,
  });
  if (nanoBanana3Issue) {
    throw new GenerationTaskSubmissionError(nanoBanana3Issue.message, 400, "BAD_REQUEST");
  }
  const finalized = finalizeMarketingImageRequest({
    prompt: data.prompt,
    aspectRatio,
    imageSize: data.imageSize,
    model: data.model,
    numberOfImages: imageCount,
    referenceImages: data.referenceImages,
    quality,
    width,
    height,
    background: modelConfig.supportsBackground ? data.background : undefined,
    midjourneyOptions: data.midjourneyOptions,
    longImage: data.longImage,
  });
  if (!finalized.ok) {
    throw new GenerationTaskSubmissionError(finalized.message, 400, "BAD_REQUEST");
  }
  return finalized.request;
}

function getMarketingTaskMetadata(data: {
  toolSlug: string;
  promptSlug?: string;
  rawPrompt?: string;
}) {
  const displayPrompt = data.rawPrompt ? stripEmbeddedImageData(data.rawPrompt).trim() : "";
  return {
    ...(displayPrompt ? { displayPrompt } : {}),
    marketingTool: {
      toolSlug: data.toolSlug,
      ...(data.promptSlug ? { promptSlug: data.promptSlug } : {}),
    },
  };
}

type MarketingToolDb = Pick<typeof db, "query">;

async function findSucceededMarketingToolTask({
  database,
  taskId,
  userId,
}: {
  database: MarketingToolDb;
  taskId: string;
  userId: string;
}) {
  const task = await database.query.generationTasks.findFirst({
    where: and(
      eq(generationTasks.id, taskId),
      eq(generationTasks.userId, userId),
      eq(generationTasks.source, "marketing_tool"),
      isNull(generationTasks.projectId),
      isNull(generationTasks.deletedAt),
    ),
  });

  return task?.status === "succeeded" ? task : null;
}

async function findMarketingToolImportMedia({
  database,
  mediaId,
  taskId,
  userId,
}: {
  database: MarketingToolDb;
  mediaId: string;
  taskId: string;
  userId: string;
}) {
  const task = await findSucceededMarketingToolTask({
    database,
    taskId,
    userId,
  });

  if (!task) {
    return null;
  }

  const taskMedia = task.results?.find(
    (entry) =>
      entry.mediaId === mediaId && (entry.mediaType === "image" || entry.mediaType === "video"),
  );
  if (!taskMedia) {
    return null;
  }

  const media = await database.query.aiImages.findFirst({
    where: and(
      eq(aiImages.id, mediaId),
      eq(aiImages.userId, userId),
      isNull(aiImages.projectId),
      eq(aiImages.mediaType, taskMedia.mediaType),
      eq(aiImages.status, "completed"),
    ),
  });
  if (!media) {
    return null;
  }

  return { task, media };
}

async function findMarketingToolDecomposeTask({
  database,
  taskId,
  userId,
}: {
  database: MarketingToolDb;
  taskId: string;
  userId: string;
}) {
  const task = await findSucceededMarketingToolTask({ database, taskId, userId });
  if (!task?.results?.length) {
    return null;
  }

  try {
    const request = extractImageTaskPayload(task.requestPayload);
    if (request.operation !== "decompose") {
      return null;
    }
  } catch {
    return null;
  }

  return task.results.every((result) => result.mediaType === "image") ? task : null;
}

function serializeImportMedia(media: typeof aiImages.$inferSelect) {
  return {
    id: media.id,
    r2Url: media.r2Url,
    mediaType: media.mediaType,
    prompt: media.prompt,
    model: media.model,
    aspectRatio: media.aspectRatio,
    imageSize: media.imageSize,
    width: media.width,
    height: media.height,
    duration: media.duration,
    coverUrl: media.coverR2Url,
  };
}

function getCanvasUrl(taskId: string, mediaId?: string) {
  const params = mediaId
    ? new URLSearchParams({ importMedia: mediaId, marketingTask: taskId })
    : new URLSearchParams({ marketingTask: taskId });
  return `/canvas/new?${params}`;
}

const marketingToolsRoute = new Hono()
  .route("/video", marketingVideoRoute)
  .route("/upload", marketingToolUploadRoute)
  .route("/layerize", layerizeMarketingToolRoute)
  .route("/image-to-prompt", imageToPromptRoute)
  .post("/generate", zValidator("json", generateMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    if (!isSelfHostMode() && !aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image generation is not configured");
    }

    const data = c.req.valid("json");
    if (!isImageGenerationMarketingTool(data.toolSlug)) {
      return errors.badRequest(c, "Unsupported marketing tool");
    }

    const referenceImageError = validateMarketingToolReferenceImages(
      data.toolSlug,
      data.referenceImages,
    );
    if (referenceImageError) {
      return errors.badRequest(c, referenceImageError);
    }

    const uploadUrlError = await validateMarketingToolUrls({
      r2Service: c.var.r2Service,
      urls: data.referenceImages,
      userId: session.user.id,
    });
    if (uploadUrlError) return errors.badRequest(c, uploadUrlError);

    const generationData = normalizeMarketingGenerationData(data);
    if (!generationData) {
      return errors.badRequest(c, "Invalid tool options or creative brief");
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    try {
      const task = await submitGenerationTask(
        {
          type: "image_generate",
          userId: session.user.id,
          projectId: null,
          aiService,
          source: "marketing_tool",
          metadata: getMarketingTaskMetadata({ ...generationData, rawPrompt: data.prompt }),
          request: normalizeImageRequest(generationData),
        },
        {
          idempotencyKey: c.req.header("idempotency-key"),
          approvedMicroUsd: data.approvedMicroUsd,
          approvalIsCap: true,
        },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }

      const message =
        error instanceof Error ? error.message : "Failed to submit marketing tool task";
      return errors.internal(c, message);
    }
  })
  .post("/upscale", zValidator("json", upscaleMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    if (!isSelfHostMode() && !aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image upscale is not configured");
    }

    const data = c.req.valid("json");
    if (!UPSCALE_TOOL_SLUGS.has(data.toolSlug)) {
      return errors.badRequest(c, "Unsupported marketing tool");
    }

    const imageUrlError = await validateMarketingToolImageUrl({
      r2Service: c.var.r2Service,
      url: data.imageUrl,
      userId: session.user.id,
    });
    if (imageUrlError) return errors.badRequest(c, imageUrlError);

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    try {
      const task = await submitGenerationTask(
        {
          type: "image_upscale",
          userId: session.user.id,
          projectId: null,
          aiService,
          source: "marketing_tool",
          metadata: getMarketingTaskMetadata(data),
          request: {
            imageData: data.imageUrl,
            upscaleFactor: data.upscaleFactor,
          },
        },
        {
          idempotencyKey: c.req.header("idempotency-key"),
          approvedMicroUsd: data.approvedMicroUsd,
          approvalIsCap: true,
        },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }

      const message =
        error instanceof Error ? error.message : "Failed to submit marketing tool upscale task";
      return errors.internal(c, message);
    }
  })
  .post(
    "/remove-background",
    zValidator("json", removeBackgroundMarketingToolSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) {
        return errors.unauthorized(c);
      }

      const aiService = c.var.aiService;
      if (!isSelfHostMode() && !aiService.isConfigured()) {
        return errors.serviceUnavailable(c, "AI background removal is not configured");
      }

      const data = c.req.valid("json");
      if (!REMOVE_BACKGROUND_TOOL_SLUGS.has(data.toolSlug)) {
        return errors.badRequest(c, "Unsupported marketing tool");
      }

      const imageUrlError = await validateMarketingToolImageUrl({
        r2Service: c.var.r2Service,
        url: data.imageUrl,
        userId: session.user.id,
      });
      if (imageUrlError) return errors.badRequest(c, imageUrlError);

      const rateLimitError = checkAIRateLimit(c, session.user.id);
      if (rateLimitError) return rateLimitError;

      try {
        const task = await submitGenerationTask(
          {
            type: "image_background_remove",
            userId: session.user.id,
            projectId: null,
            aiService,
            source: "marketing_tool",
            metadata: getMarketingTaskMetadata(data),
            request: {
              imageData: data.imageUrl,
            },
          },
          {
            idempotencyKey: c.req.header("idempotency-key"),
            approvedMicroUsd: data.approvedMicroUsd,
            approvalIsCap: true,
          },
        );

        return ok(c, { task }, 201);
      } catch (error) {
        if (error instanceof GenerationTaskSubmissionError) {
          return err(c, error.status, error.message, error.code, undefined, error.details);
        }

        const message =
          error instanceof Error
            ? error.message
            : "Failed to submit marketing tool background removal task";
        return errors.internal(c, message);
      }
    },
  )
  .post("/status", zValidator("json", statusMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskIds } = c.req.valid("json");
    const tasks = await getGenerationTaskStatuses({
      userId: session.user.id,
      taskIds,
      includeQueueMetadata: false,
    });

    return ok(c, {
      tasks: tasks
        .filter((task) => task.source === "marketing_tool")
        .map((task) => serializeMarketingToolTask(task)),
    });
  })
  .post("/history", zValidator("json", marketingToolHistorySchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { toolSlug, limit, cursor } = c.req.valid("json");
    if (toolSlug && !isSupportedMarketingTool(toolSlug)) {
      return errors.badRequest(c, "Unsupported marketing tool");
    }

    const layerizeSlugs = ["image-layer-separator", "seedream-5-pro-layerize", "bria-ad-delayer"];
    const historySlugs = layerizeSlugs.includes(toolSlug ?? "") ? layerizeSlugs : [toolSlug ?? ""];

    const taskIds = await db
      .select({
        id: generationTasks.id,
        // Preserve PostgreSQL microseconds so pagination cannot skip same-millisecond tasks.
        createdAt: sql<string>`to_char(${generationTasks.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      })
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, session.user.id),
          eq(generationTasks.source, "marketing_tool"),
          isNull(generationTasks.projectId),
          isNull(generationTasks.deletedAt),
          toolSlug
            ? inArray(
                sql`${generationTasks.requestPayload}->'metadata'->'marketingTool'->>'toolSlug'`,
                historySlugs,
              )
            : undefined,
          cursor
            ? sql`(${generationTasks.createdAt}, ${generationTasks.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(desc(generationTasks.createdAt), desc(generationTasks.id))
      .limit(limit + 1);

    const page = taskIds.slice(0, limit);
    const last = page.at(-1);
    const nextCursor =
      taskIds.length > limit && last ? { createdAt: last.createdAt, id: last.id } : null;
    const mediaFacts: Record<
      string,
      { width: number; height: number; fileSize: number; mimeType: string }
    > = {};
    if (page.length === 0) return ok(c, { tasks: [], nextCursor: null, mediaFacts });

    const tasks = await getGenerationTaskStatuses({
      userId: session.user.id,
      taskIds: page.map((task) => task.id),
      includeQueueMetadata: false,
    });
    const tasksById = new Map(tasks.map((task) => [task.id, task]));

    const serialized = page.flatMap(({ id }) => {
      const task = tasksById.get(id);
      return task
        ? [{ ...serializeMarketingToolTask(task), generation: describeStudioGeneration(task) }]
        : [];
    });
    const ids = new Set(
      serialized.flatMap((task) =>
        (task.results ?? []).flatMap((result) =>
          result.mediaType === "image" ? [result.mediaId] : [],
        ),
      ),
    );
    if (ids.size) {
      const rows = await db
        .select({
          id: aiImages.id,
          width: aiImages.width,
          height: aiImages.height,
          fileSize: aiImages.fileSize,
          mimeType: aiImages.mimeType,
        })
        .from(aiImages)
        .where(
          and(
            eq(aiImages.userId, session.user.id),
            eq(aiImages.mediaType, "image"),
            inArray(aiImages.id, [...ids]),
          ),
        );
      for (const { id, ...facts } of rows) mediaFacts[id] = facts;
    }
    return ok(c, { tasks: serialized, nextCursor, mediaFacts });
  })
  .post("/import-media", zValidator("json", importMarketingToolMediaSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskId, mediaId } = c.req.valid("json");
    const result = await findMarketingToolImportMedia({
      database: db,
      userId: session.user.id,
      taskId,
      mediaId,
    });

    if (!result) {
      return errors.notFound(c, "Marketing tool result not found");
    }

    return ok(c, { media: serializeImportMedia(result.media) });
  })
  .post("/continue", zValidator("json", continueMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskId, mediaId } = c.req.valid("json");

    if (!mediaId) {
      const task = await findMarketingToolDecomposeTask({
        database: db,
        userId: session.user.id,
        taskId,
      });
      if (!task) {
        return errors.notFound(c, "Marketing tool result not found");
      }

      return ok(c, { canvasUrl: getCanvasUrl(task.id) });
    }

    const result = await findMarketingToolImportMedia({
      database: db,
      userId: session.user.id,
      taskId,
      mediaId,
    });

    if (!result) {
      return errors.notFound(c, "Marketing tool result not found");
    }

    return ok(c, {
      mediaId: result.media.id,
      canvasUrl: getCanvasUrl(result.task.id, result.media.id),
    });
  });

export default marketingToolsRoute;

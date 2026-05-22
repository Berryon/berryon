import { zValidator } from "@hono/zod-validator";
import {
  type AIModel,
  type AspectRatio,
  type ImageQuality,
  aiModelSchema,
  aspectRatioSchema,
  getImageModelConfig,
  imageQualitySchema,
  imageSizeSchema,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../db";
import { aiImages, generationTasks, projects } from "../../db/schema";
import { env } from "../../env";
import type { GenerateImageTaskRequest } from "../../lib/generation-task-pricing";
import {
  GenerationTaskSubmissionError,
  getGenerationTaskStatuses,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit } from "../ai-images/helpers";

const IMAGE_GENERATION_TOOL_SLUGS = new Set([
  "ai-product-photo-editor",
  "ai-background-generator",
  "ai-infographic-generator",
  "ai-ad-creative-generator",
]);

const GPT2_DIMENSIONS_BY_RATIO: Partial<Record<AspectRatio, { width: number; height: number }>> = {
  "1:1": { width: 1024, height: 1024 },
  "3:2": { width: 1536, height: 1024 },
  "2:3": { width: 1024, height: 1536 },
  "4:3": { width: 1280, height: 960 },
  "3:4": { width: 960, height: 1280 },
  "5:4": { width: 1280, height: 1024 },
  "4:5": { width: 1024, height: 1280 },
  "16:9": { width: 1536, height: 864 },
  "9:16": { width: 864, height: 1536 },
  "21:9": { width: 1344, height: 576 },
};

const generateMarketingToolSchema = z.object({
  toolSlug: z.string().min(1),
  prompt: z.string().trim().min(1).max(6000),
  model: aiModelSchema.default("gpt-image-2"),
  aspectRatio: aspectRatioSchema.default("4:5"),
  imageSize: imageSizeSchema.default("1K"),
  numberOfImages: z.coerce.number().int().min(1).max(4).default(1),
  quality: imageQualitySchema.optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const statusMarketingToolSchema = z.object({
  taskIds: z.array(z.string().uuid()).min(1).max(20),
});

const continueMarketingToolSchema = z.object({
  taskId: z.string().uuid(),
  mediaId: z.string().uuid(),
});

function getDefaultDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  return GPT2_DIMENSIONS_BY_RATIO[aspectRatio] ?? { width: 1024, height: 1024 };
}

function normalizeImageRequest(
  data: z.infer<typeof generateMarketingToolSchema>,
): GenerateImageTaskRequest {
  const modelConfig = getImageModelConfig(data.model as AIModel);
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

  if (!modelConfig.supportsN && imageCount > 1) {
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

  return {
    prompt: data.prompt,
    aspectRatio,
    imageSize: data.imageSize,
    model: data.model,
    numberOfImages: imageCount,
    quality,
    width,
    height,
  };
}

type MarketingToolDb = Pick<typeof db, "query">;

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
  const task = await database.query.generationTasks.findFirst({
    where: and(
      eq(generationTasks.id, taskId),
      eq(generationTasks.userId, userId),
      eq(generationTasks.source, "marketing_tool"),
      isNull(generationTasks.projectId),
    ),
  });

  if (!task || task.status !== "succeeded") {
    return null;
  }

  const taskMedia = task.results?.find(
    (entry) => entry.mediaId === mediaId && entry.mediaType === "image",
  );
  if (!taskMedia) {
    return null;
  }

  const media = await database.query.aiImages.findFirst({
    where: and(eq(aiImages.id, mediaId), eq(aiImages.userId, userId), isNull(aiImages.projectId)),
  });
  if (!media) {
    return null;
  }

  return { task, media };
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
  };
}

function getCanvasUrl(projectId: string, taskId: string, mediaId: string) {
  const url = new URL(`/canvas/${projectId}`, env.FRONTEND_URL);
  url.searchParams.set("importMedia", mediaId);
  url.searchParams.set("marketingTask", taskId);
  return url.toString();
}

const marketingToolsRoute = new Hono()
  .post("/generate", zValidator("json", generateMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image generation is not configured");
    }

    const data = c.req.valid("json");
    if (!IMAGE_GENERATION_TOOL_SLUGS.has(data.toolSlug)) {
      return errors.badRequest(c, "Unsupported marketing tool");
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    try {
      const task = await submitGenerationTask({
        type: "image_generate",
        userId: session.user.id,
        projectId: null,
        aiService,
        source: "marketing_tool",
        request: normalizeImageRequest(data),
      });

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code);
      }

      const message =
        error instanceof Error ? error.message : "Failed to submit marketing tool task";
      return errors.internal(c, message);
    }
  })
  .post("/status", zValidator("json", statusMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskIds } = c.req.valid("json");
    const tasks = await getGenerationTaskStatuses({
      userId: session.user.id,
      taskIds,
    });

    return ok(c, { tasks: tasks.filter((task) => task.source === "marketing_tool") });
  })
  .post("/import-media", zValidator("json", continueMarketingToolSchema), async (c) => {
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

    const result = await db.transaction(async (tx) => {
      const source = await findMarketingToolImportMedia({
        database: tx,
        userId: session.user.id,
        taskId,
        mediaId,
      });
      if (!source) {
        return null;
      }

      const [project] = await tx
        .insert(projects)
        .values({
          userId: session.user.id,
          name: "Marketing tool canvas",
          description: "Imported from a Berryon marketing tool result.",
        })
        .returning();

      return {
        project,
        media: source.media,
      };
    });

    if (!result) {
      return errors.notFound(c, "Marketing tool result not found");
    }

    return ok(
      c,
      {
        projectId: result.project.id,
        mediaId: result.media.id,
        canvasUrl: getCanvasUrl(result.project.id, taskId, result.media.id),
      },
      201,
    );
  });

export default marketingToolsRoute;

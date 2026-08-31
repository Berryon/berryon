import { zValidator } from "@hono/zod-validator";
import {
  type AIModel,
  type AspectRatio,
  generateImageSchema,
  getImageModelConfig,
  publishExploreWorkSchema,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import { exploreWorks, generationTasks } from "../db/schema";
import { ExploreServiceError, publishExploreWork } from "../lib/explore-service";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../lib/generation-task-service";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { checkAIRateLimit } from "./ai-images/helpers";

const DIMENSION_ASPECT_RATIOS: readonly AspectRatio[] = [
  "1:1",
  "3:2",
  "2:3",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
];

const showcasePublishTaskSchema = publishExploreWorkSchema
  .omit({ projectId: true, selectedAssets: true, coverMediaId: true })
  .extend({
    taskId: z.string().uuid(),
    category: z.string().trim().max(80).default("showcase"),
    assetTitles: z.array(z.string().trim().max(120)).max(24).optional(),
    coverMediaId: z.string().uuid().optional(),
  });

const hideShowcaseWorkSchema = z.object({
  workId: z.string().uuid(),
});

function deriveAspectRatioFromDimensions(width: number, height: number): AspectRatio {
  const targetRatio = width / height;
  let bestRatio: AspectRatio = "1:1";
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of DIMENSION_ASPECT_RATIOS) {
    const [candidateWidth, candidateHeight] = candidate.split(":").map(Number);
    const candidateRatio = candidateWidth / candidateHeight;
    const distance = Math.abs(Math.log(targetRatio / candidateRatio));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestRatio = candidate;
    }
  }

  return bestRatio;
}

function getTaskMediaIds(task: typeof generationTasks.$inferSelect): string[] {
  return [...new Set(task.results?.map((result) => result.mediaId) ?? [])];
}

function handleShowcaseError(c: Context, error: unknown) {
  if (error instanceof GenerationTaskSubmissionError) {
    return err(c, error.status, error.message, error.code, undefined, error.details);
  }

  if (error instanceof ExploreServiceError) {
    if (error.code === "FORBIDDEN") {
      return errors.forbidden(c, error.message);
    }
    if (error.code === "NOT_FOUND") {
      return errors.notFound(c, error.message);
    }
    return errors.badRequest(c, error.message);
  }

  throw error;
}

const adminShowcaseRoute = new Hono()
  .post("/submit", requireAdmin, zValidator("json", generateImageSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image generation is not configured");
    }

    const data = c.req.valid("json");
    const { projectId, prompt, negativePrompt, aspectRatio, imageSize, model, numberOfImages } =
      data;
    const modelConfig = getImageModelConfig(model as AIModel);
    const imageCount = numberOfImages || 1;
    let requestAspectRatio = aspectRatio;
    let requestWidth = data.width;
    let requestHeight = data.height;

    if (!modelConfig.supportedSizes.includes(imageSize)) {
      return errors.badRequest(
        c,
        `Model ${modelConfig.name} does not support image size ${imageSize}`,
      );
    }

    if (
      !modelConfig.supportsCustomDimensions &&
      !modelConfig.supportedAspectRatios.includes(aspectRatio)
    ) {
      return errors.badRequest(
        c,
        `Model ${modelConfig.name} does not support aspect ratio ${aspectRatio}`,
      );
    }

    if (imageCount > modelConfig.maxImages) {
      return errors.badRequest(
        c,
        `Model ${modelConfig.name} supports at most ${modelConfig.maxImages} images per request`,
      );
    }

    if (!modelConfig.supportsN && !modelConfig.fixedOutputCount && imageCount > 1) {
      return errors.badRequest(c, `Model ${modelConfig.name} does not support batch generation`);
    }

    if (modelConfig.supportsQuality && !data.quality) {
      return errors.badRequest(c, `Model ${modelConfig.name} requires quality`);
    }
    const quality = modelConfig.supportsQuality ? data.quality : undefined;

    if (modelConfig.supportsCustomDimensions) {
      if (aspectRatio === "auto") {
        requestAspectRatio = "auto";
        requestWidth = undefined;
        requestHeight = undefined;
      } else if (!data.width || !data.height) {
        return errors.badRequest(c, "width and height are required for this model");
      } else {
        const dimErr = validateGptImage2Dimensions(data.width, data.height);
        if (dimErr) {
          return errors.badRequest(c, dimErr);
        }
        requestAspectRatio = deriveAspectRatioFromDimensions(data.width, data.height);
      }
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) {
      return rateLimitError;
    }

    try {
      const task = await submitGenerationTask(
        {
          type: "image_generate",
          userId: session.user.id,
          projectId,
          aiService,
          source: "ui",
          request: {
            projectId,
            prompt,
            negativePrompt,
            aspectRatio: requestAspectRatio,
            imageSize,
            model,
            numberOfImages: imageCount,
            referenceImages: data.referenceImages,
            quality,
            width: requestWidth,
            height: requestHeight,
            midjourneyOptions: data.midjourneyOptions,
          },
        },
        { idempotencyKey: c.req.header("idempotency-key") },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      return handleShowcaseError(c, error);
    }
  })
  .post("/publish-task", requireAdmin, zValidator("json", showcasePublishTaskSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const input = c.req.valid("json");
    const [task] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, input.taskId))
      .limit(1);

    if (!task) {
      return errors.notFound(c, "Task not found");
    }

    if (task.userId !== session.user.id) {
      return errors.forbidden(c, "You do not have access to this task");
    }

    if (task.status !== "succeeded") {
      return errors.badRequest(c, "Only succeeded tasks can be published");
    }

    if (!task.projectId) {
      return errors.badRequest(c, "Only project-backed tasks can be published");
    }

    const mediaIds = getTaskMediaIds(task);
    if (mediaIds.length === 0) {
      return errors.badRequest(c, "Task has no publishable media results");
    }

    const selectedAssets = mediaIds.map((mediaId, index) => ({
      taskId: task.id,
      mediaId,
      ...(input.assetTitles?.[index] ? { title: input.assetTitles[index] } : {}),
    }));

    try {
      const work = await publishExploreWork(
        session.user.id,
        {
          projectId: task.projectId,
          title: input.title,
          description: input.description,
          category: "showcase",
          publicCategorySlug: input.publicCategorySlug,
          tags: input.tags,
          promptVisibility: input.promptVisibility,
          referencesVisibility: input.referencesVisibility,
          remixAllowed: input.remixAllowed,
          selectedAssets,
          coverMediaId: input.coverMediaId ?? mediaIds[0],
        },
        c.var.r2Service,
      );

      return ok(c, { work }, 201);
    } catch (error) {
      return handleShowcaseError(c, error);
    }
  })
  .post("/hide", requireAdmin, zValidator("json", hideShowcaseWorkSchema), async (c) => {
    const [hiddenWork] = await db
      .update(exploreWorks)
      .set({ isPublic: false, updatedAt: new Date() })
      .where(
        and(
          eq(exploreWorks.id, c.req.valid("json").workId),
          eq(exploreWorks.category, "showcase"),
          eq(exploreWorks.isPublic, true),
          isNull(exploreWorks.deletedAt),
        ),
      )
      .returning({ id: exploreWorks.id });

    if (!hiddenWork) {
      return errors.notFound(c, "Showcase work not found");
    }

    return ok(c, { workId: hiddenWork.id });
  });

export default adminShowcaseRoute;

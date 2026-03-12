/**
 * AI Video Generation Route
 * POST /ai-images/video
 */

import { zValidator } from "@hono/zod-validator";
import { generateVideoSchema, getProviderForModel } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, aiUsageHistory } from "../../db/schema";
import { deductCredits } from "../../lib/credits-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import "../../services/types";
import {
  DEFAULT_VIDEO_MODEL,
  checkAIRateLimit,
  checkUserCredits,
  generateVideoKey,
  logUsageFailure,
  verifyProjectAccess,
} from "./helpers";

const videoRoute = new Hono().post("/", zValidator("json", generateVideoSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;
  const r2Service = c.var.r2Service;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI video generation is not configured");
  }

  const data = c.req.valid("json");
  const { projectId, prompt, aspectRatio, model, duration, referenceImage } = data;

  const hasReferenceImage = !!referenceImage;
  const operation = hasReferenceImage ? "image-to-video" : "text-to-video";
  const usedModel = model || DEFAULT_VIDEO_MODEL;

  // Rate limiting
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  // Verify project access
  const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
  if (projectError) return projectError;

  // Check credits
  const creditsRequired = aiService.estimateVideoCredits({ prompt, model });
  const { error: creditsError, userRecord } = await checkUserCredits(
    c,
    session.user.id,
    creditsRequired,
  );
  if (creditsError || !userRecord) return creditsError;

  // Generate video
  const startTime = Date.now();
  let videoResult: Awaited<ReturnType<typeof aiService.generateVideo>>;

  try {
    videoResult = await aiService.generateVideo({
      prompt,
      model,
      aspectRatio,
      duration,
      referenceImage,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error during video generation";
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation,
      model: usedModel,
      provider: getProviderForModel(usedModel),
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, errorMessage);
  }

  // Upload video to R2
  const videoKey = generateVideoKey(projectId);
  let uploadResult: Awaited<ReturnType<typeof r2Service.upload>>;

  try {
    uploadResult = await r2Service.upload({
      key: videoKey,
      data: videoResult.videoData,
      contentType: videoResult.mimeType,
      metadata: { userId: session.user.id, projectId },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Failed to upload video";
    console.error("[Video] R2 upload failed:", error);
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation,
      model: usedModel,
      provider: getProviderForModel(usedModel),
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, "Failed to save generated video");
  }

  // Write to DB in a transaction
  let creditsRemaining = userRecord.credits - creditsRequired;
  const videoRecord = await db.transaction(async (tx) => {
    const { balanceAfter } = await deductCredits(
      session.user.id,
      creditsRequired,
      "video",
      { projectId, model: usedModel, operation },
      tx,
    );
    creditsRemaining = balanceAfter;

    const [record] = await tx
      .insert(aiImages)
      .values({
        projectId,
        userId: session.user.id,
        mediaType: "video",
        prompt,
        model: usedModel,
        aspectRatio: aspectRatio || "16:9",
        r2Key: videoKey,
        r2Url: uploadResult.url,
        width: aspectRatio === "9:16" ? 720 : aspectRatio === "1:1" ? 1080 : 1280,
        height: aspectRatio === "9:16" ? 1280 : aspectRatio === "1:1" ? 1080 : 720,
        fileSize: uploadResult.size,
        mimeType: videoResult.mimeType,
        duration,
        creditsUsed: creditsRequired,
        status: "completed",
      })
      .returning();

    await tx.insert(aiUsageHistory).values({
      userId: session.user.id,
      projectId,
      imageId: record.id,
      operation,
      model: usedModel,
      provider: getProviderForModel(usedModel),
      creditsCharged: creditsRequired,
      durationMs: videoResult.durationMs,
      success: true,
    });

    return record;
  });

  return ok(
    c,
    {
      video: videoRecord,
      creditsUsed: creditsRequired,
      creditsRemaining,
    },
    201,
  );
});

export default videoRoute;

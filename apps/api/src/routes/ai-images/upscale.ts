/**
 * AI Image Upscale Route
 * POST /ai-images/upscale
 */

import { zValidator } from "@hono/zod-validator";
import { quoteUpscaleCredits, upscaleImageSchema } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, aiUsageHistory } from "../../db/schema";
import { spendCreditsDirect } from "../../lib/credits-service";
import {
  type UpscaleImageResult,
  getImageSizeFromBuffer,
  resolveImageToBuffer,
} from "../../lib/imagen-upscale";
import { getSessionOrMock } from "../../lib/mock-session";
import type { UploadResult } from "../../lib/r2";
import { errors, ok } from "../../lib/response";
import "../../services/types";
import {
  checkAIRateLimit,
  checkUserCredits,
  logUsageFailure,
  verifyProjectAccess,
} from "./helpers";

const UPSCALE_MODEL = "fal-ai/seedvr/upscale/image";
const UPSCALE_PROVIDER = "fal";

const upscaleRoute = new Hono().post("/", zValidator("json", upscaleImageSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;
  const r2Service = c.var.r2Service;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI image upscale is not configured");
  }

  const data = c.req.valid("json");
  const { projectId, imageData, upscaleFactor } = data;

  // Rate limiting
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  // Verify project access
  const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
  if (projectError) return projectError;

  // Dynamic credits: cost scales with output megapixels. We probe the source
  // image buffer for dimensions so the quote is billed before the API call.
  // If dimensions are unreadable (rare), fall back to the minimum charge.
  let inputWidth = 0;
  let inputHeight = 0;
  try {
    const inputBuffer = await resolveImageToBuffer(imageData);
    const dims = getImageSizeFromBuffer(inputBuffer);
    if (dims) {
      inputWidth = dims.width;
      inputHeight = dims.height;
    }
  } catch (error) {
    return errors.internal(
      c,
      error instanceof Error ? error.message : "Failed to read source image",
    );
  }

  const creditsRequired = quoteUpscaleCredits({
    inputWidth,
    inputHeight,
    factor: upscaleFactor,
  }).finalCredits;

  const { error: creditsError, userRecord } = await checkUserCredits(
    c,
    session.user.id,
    creditsRequired,
    "upscale",
  );
  if (creditsError || !userRecord) return creditsError;

  // Upscale image
  const startTime = Date.now();
  let upscaleResult: UpscaleImageResult;

  try {
    upscaleResult = await aiService.upscaleImage({ imageData, upscaleFactor });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error during upscale";
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation: "upscale",
      model: UPSCALE_MODEL,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, errorMessage);
  }

  // Upload to R2
  const imageKey = r2Service.generateImageKey(session.user.id, projectId);
  let uploadResult: UploadResult;

  try {
    uploadResult = await r2Service.upload({
      key: imageKey,
      data: upscaleResult.imageData,
      contentType: upscaleResult.mimeType,
      metadata: { userId: session.user.id, projectId, operation: "upscale" },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Failed to upload image";
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation: "upscale",
      model: UPSCALE_MODEL,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, "Failed to save upscaled image");
  }

  // Save to database
  let creditsRemaining = userRecord.credits - creditsRequired;
  const result = await db.transaction(async (tx) => {
    const { balanceAfter } = await spendCreditsDirect(
      {
        userId: session.user.id,
        amount: creditsRequired,
        type: "upscale",
        metadata: { projectId, upscaleFactor },
      },
      tx,
    );
    creditsRemaining = balanceAfter;

    const [imageRecord] = await tx
      .insert(aiImages)
      .values({
        projectId,
        userId: session.user.id,
        prompt: `Upscale ${upscaleFactor}`,
        model: UPSCALE_MODEL,
        aspectRatio: "1:1",
        r2Key: imageKey,
        r2Url: uploadResult.url,
        width: 0, // Actual dimensions are in the output image
        height: 0,
        fileSize: uploadResult.size,
        mimeType: upscaleResult.mimeType,
        creditsUsed: creditsRequired,
        status: "completed",
      })
      .returning();

    await tx.insert(aiUsageHistory).values({
      userId: session.user.id,
      projectId,
      imageId: imageRecord.id,
      operation: "upscale",
      model: UPSCALE_MODEL,
      provider: UPSCALE_PROVIDER,
      creditsCharged: creditsRequired,
      durationMs: upscaleResult.durationMs,
      success: true,
    });

    return imageRecord;
  });

  return ok(
    c,
    {
      image: result,
      creditsUsed: creditsRequired,
      creditsRemaining,
    },
    201,
  );
});

export default upscaleRoute;

/**
 * AI Image Inpainting Route
 * POST /ai-images/inpaint
 */

import { zValidator } from "@hono/zod-validator";
import { inpaintImageSchema, quoteFixedOperationCredits } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, aiUsageHistory } from "../../db/schema";
import { spendCreditsDirect } from "../../lib/credits-service";
import type { GenerateImageResult } from "../../lib/generation-types";
import { getSessionOrMock } from "../../lib/mock-session";
import type { UploadResult } from "../../lib/r2";
import { errors, ok } from "../../lib/response";
import "../../services/types";
import {
  DEFAULT_MODEL,
  checkAIRateLimit,
  checkUserCredits,
  logUsageFailure,
  verifyProjectAccess,
} from "./helpers";

const inpaintRoute = new Hono().post("/", zValidator("json", inpaintImageSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;
  const r2Service = c.var.r2Service;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI image generation is not configured");
  }

  const data = c.req.valid("json");
  const { projectId, prompt, imageData, maskData } = data;

  // Rate limiting
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  // Verify project access
  const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
  if (projectError) return projectError;

  // Check credits
  const creditsRequired = quoteFixedOperationCredits("image-edit").finalCredits;
  const { error: creditsError, userRecord } = await checkUserCredits(
    c,
    session.user.id,
    creditsRequired,
    "inpaint",
  );
  if (creditsError || !userRecord) return creditsError;

  // Inpaint image
  const startTime = Date.now();
  let inpaintResult: GenerateImageResult;

  try {
    inpaintResult = await aiService.inpaintImage({ prompt, imageData, maskData });
  } catch (error) {
    console.error("[Inpaint] Failed:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error during inpainting";
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation: "inpaint",
      model: DEFAULT_MODEL,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, errorMessage);
  }

  // Upload to R2
  const imageKey = r2Service.generateImageKey(session.user.id, projectId, inpaintResult.mimeType);
  let uploadResult: UploadResult;

  try {
    uploadResult = await r2Service.upload({
      key: imageKey,
      data: inpaintResult.imageData,
      contentType: inpaintResult.mimeType,
      metadata: { userId: session.user.id, projectId, operation: "inpaint" },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Failed to upload image";
    await logUsageFailure({
      userId: session.user.id,
      projectId,
      operation: "inpaint",
      model: DEFAULT_MODEL,
      durationMs: Date.now() - startTime,
      errorMessage,
    });
    return errors.internal(c, "Failed to save inpainted image");
  }

  // Save to database
  let creditsRemaining = userRecord.credits - creditsRequired;
  const result = await db.transaction(async (tx) => {
    const { balanceAfter } = await spendCreditsDirect(
      {
        userId: session.user.id,
        amount: creditsRequired,
        type: "inpaint",
        metadata: { projectId },
      },
      tx,
    );
    creditsRemaining = balanceAfter;

    const [imageRecord] = await tx
      .insert(aiImages)
      .values({
        projectId,
        userId: session.user.id,
        prompt,
        model: DEFAULT_MODEL,
        aspectRatio: "1:1",
        r2Key: imageKey,
        r2Url: uploadResult.url,
        width: inpaintResult.width,
        height: inpaintResult.height,
        fileSize: uploadResult.size,
        mimeType: inpaintResult.mimeType,
        creditsUsed: creditsRequired,
        status: "completed",
      })
      .returning();

    await tx.insert(aiUsageHistory).values({
      userId: session.user.id,
      projectId,
      imageId: imageRecord.id,
      operation: "inpaint",
      model: DEFAULT_MODEL,
      provider: "fal",
      creditsCharged: creditsRequired,
      durationMs: inpaintResult.durationMs,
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

export default inpaintRoute;

/**
 * AI Image Background Removal Route
 * POST /ai-images/remove-background
 *
 * Strips the background from an input image via fal.ai Bria RMBG 2.0.
 * Returns a transparent PNG uploaded to R2. Does NOT mutate the source.
 *
 * Pricing: 2 credits per successful call (see pricing-profiles.ts).
 *
 * Note: A content-addressable cache will be added later
 * (see docs/superpowers/handoffs/2026-04-18-content-addressable-ai-cache-handoff.md).
 * The current shape deliberately keeps provider call, R2 upload, and
 * credit deduction in separate blocks so the cache can slot in cleanly.
 */

import { zValidator } from "@hono/zod-validator";
import { quoteFixedOperationCredits, removeBackgroundSchema } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, aiUsageHistory } from "../../db/schema";
import { spendCreditsDirect } from "../../lib/credits-service";
import type { RemoveBackgroundResult } from "../../lib/gemini-ai";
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

const REMOVE_BG_MODEL = "bria-rmbg-2.0";

const removeBackgroundRoute = new Hono().post(
  "/",
  zValidator("json", removeBackgroundSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    const r2Service = c.var.r2Service;

    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI background removal is not configured");
    }

    const data = c.req.valid("json");
    const { projectId, imageData } = data;

    // Rate limiting
    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    // Verify project access
    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;

    // Check credits
    const creditsRequired = quoteFixedOperationCredits("background-remove").finalCredits;
    const { error: creditsError, userRecord } = await checkUserCredits(
      c,
      session.user.id,
      creditsRequired,
      "remove-background",
    );
    if (creditsError || !userRecord) return creditsError;

    // Call provider
    const startTime = Date.now();
    let result: RemoveBackgroundResult;
    try {
      result = await aiService.removeBackground({ imageData });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error during background removal";
      await logUsageFailure({
        userId: session.user.id,
        projectId,
        operation: "remove-background",
        model: REMOVE_BG_MODEL,
        provider: "fal",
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
        data: result.imageData,
        contentType: result.mimeType,
        metadata: { userId: session.user.id, projectId, operation: "remove-background" },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to upload image";
      await logUsageFailure({
        userId: session.user.id,
        projectId,
        operation: "remove-background",
        model: REMOVE_BG_MODEL,
        provider: "fal",
        durationMs: Date.now() - startTime,
        errorMessage,
      });
      return errors.internal(c, "Failed to save background-removed image");
    }

    // Commit credits + DB rows atomically
    let creditsRemaining = userRecord.credits - creditsRequired;
    const imageRecord = await db.transaction(async (tx) => {
      const { balanceAfter } = await spendCreditsDirect(
        {
          userId: session.user.id,
          amount: creditsRequired,
          type: "background_remove",
          metadata: { projectId },
        },
        tx,
      );
      creditsRemaining = balanceAfter;

      const [inserted] = await tx
        .insert(aiImages)
        .values({
          projectId,
          userId: session.user.id,
          prompt: "Remove background",
          model: REMOVE_BG_MODEL,
          aspectRatio: "1:1",
          r2Key: imageKey,
          r2Url: uploadResult.url,
          width: result.width,
          height: result.height,
          fileSize: uploadResult.size,
          mimeType: result.mimeType,
          creditsUsed: creditsRequired,
          status: "completed",
        })
        .returning();

      await tx.insert(aiUsageHistory).values({
        userId: session.user.id,
        projectId,
        imageId: inserted.id,
        operation: "remove-background",
        model: REMOVE_BG_MODEL,
        provider: "fal",
        creditsCharged: creditsRequired,
        durationMs: result.durationMs,
        success: true,
      });

      return inserted;
    });

    return ok(
      c,
      {
        image: imageRecord,
        creditsUsed: creditsRequired,
        creditsRemaining,
      },
      201,
    );
  },
);

export default removeBackgroundRoute;

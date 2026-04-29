/**
 * AI Image Layer Decomposition Route
 * POST /ai-images/decompose
 *
 * Runs Qwen-Image-Layered (via Replicate) to split an image into RGBA
 * layers, uploads the layers to R2, deducts credits on success, and rolls
 * back fully on failure.
 */

import { zValidator } from "@hono/zod-validator";
import { ERROR_CODES, decomposeImageRequestSchema, quoteFixedOperationCredits } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiUsageHistory } from "../../db/schema";
import { env } from "../../env";
import { spendCreditsDirect } from "../../lib/credits-service";
import { DecomposeInpaintError, DecomposeNoSubjectError } from "../../lib/decompose";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import {
  checkAIRateLimit,
  checkUserCredits,
  logUsageFailure,
  verifyProjectAccess,
} from "./helpers";

const DECOMPOSE_MODEL = "qwen-image-layered";

const decomposeRoute = new Hono().post(
  "/",
  zValidator("json", decomposeImageRequestSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const aiService = c.var.aiService;
    const r2Service = c.var.r2Service;

    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image decompose is not configured");
    }

    const data = c.req.valid("json");
    const { projectId, imageUrl } = data;

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;

    // Security: imageUrl must be served from our CDN. Prevents SSRF (the
    // server-side fetch path) and cross-project access (user A using user B's
    // CDN URL with their own projectId). See spec §9.
    const cdnPrefix = `https://${env.R2_CDN_DOMAIN}/`;
    if (!imageUrl.startsWith(cdnPrefix)) {
      return err(
        c,
        400,
        "imageUrl must reference a CDN-hosted image",
        ERROR_CODES.INVALID_IMAGE_URL,
      );
    }

    const creditsRequired = quoteFixedOperationCredits("image-edit").finalCredits;
    const { error: creditsError, userRecord } = await checkUserCredits(
      c,
      session.user.id,
      creditsRequired,
      "decompose",
    );
    if (creditsError || !userRecord) return creditsError;

    const startTime = Date.now();

    // --- Run the pipeline
    let pipeline: Awaited<ReturnType<typeof aiService.decomposeImage>>;
    try {
      pipeline = await aiService.decomposeImage({ imageUrl });
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const message = error instanceof Error ? error.message : "Decompose failed";
      await logUsageFailure({
        userId: session.user.id,
        projectId,
        operation: "decompose",
        provider: "replicate",
        model: DECOMPOSE_MODEL,
        durationMs,
        errorMessage: message,
      });

      if (error instanceof DecomposeNoSubjectError) {
        return err(c, 400, message, ERROR_CODES.DECOMPOSE_NO_SUBJECT);
      }
      if (error instanceof DecomposeInpaintError) {
        return err(c, 502, message, ERROR_CODES.DECOMPOSE_INPAINT_FAILED);
      }
      return err(c, 500, message, ERROR_CODES.DECOMPOSE_FAILED);
    }

    // --- Upload every layer to R2
    // Subject layers are pre-cropped to the bbox of visible content, so the
    // asset size is minimal. bbox is normalized [0, 1] relative to the source
    // so the frontend can place each layer without knowing source pixel size.
    const uploaded: Array<{
      type: "background" | "subject";
      r2Url: string;
      index: number;
      bbox: { x: number; y: number; w: number; h: number };
    }> = [];

    try {
      for (const layer of pipeline.layers) {
        const key = r2Service.generateImageKey(session.user.id, projectId);
        const upload = await r2Service.upload({
          key,
          data: layer.imageData,
          contentType: layer.mimeType,
          metadata: {
            userId: session.user.id,
            projectId,
            operation: "decompose",
            layerType: layer.type,
          },
        });
        uploaded.push({
          type: layer.type,
          r2Url: upload.url,
          index: layer.index,
          bbox: layer.bbox,
        });
      }
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const message = error instanceof Error ? error.message : "R2 upload failed";
      await logUsageFailure({
        userId: session.user.id,
        projectId,
        operation: "decompose",
        provider: "replicate",
        model: DECOMPOSE_MODEL,
        durationMs,
        errorMessage: message,
      });
      return err(c, 500, message, ERROR_CODES.DECOMPOSE_FAILED);
    }

    // --- Persist credits + usage history atomically
    let creditsRemaining = userRecord.credits - creditsRequired;
    await db.transaction(async (tx) => {
      const { balanceAfter } = await spendCreditsDirect(
        {
          userId: session.user.id,
          amount: creditsRequired,
          type: "decompose",
          metadata: { projectId, layerCount: uploaded.length },
        },
        tx,
      );
      creditsRemaining = balanceAfter;

      await tx.insert(aiUsageHistory).values({
        userId: session.user.id,
        projectId,
        operation: "decompose",
        model: DECOMPOSE_MODEL,
        provider: "replicate",
        creditsCharged: creditsRequired,
        durationMs: pipeline.totalDurationMs,
        success: true,
      });
    });

    return ok(
      c,
      {
        layers: uploaded,
        creditsUsed: creditsRequired,
        creditsRemaining,
      },
      201,
    );
  },
);

export default decomposeRoute;

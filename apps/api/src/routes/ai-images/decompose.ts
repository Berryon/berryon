/**
 * AI Image Layer Decomposition Route
 * POST /ai-images/decompose
 *
 * Submits a decompose task to the generation queue and returns the created
 * task summary. The worker later runs Seedream 5 Pro Layerize on APIMart,
 * uploads the returned layers to R2, and the finalized result appears in
 * aiImages + generation_tasks.results.
 */

import { zValidator } from "@hono/zod-validator";
import { decomposeImageRequestSchema, ERROR_CODES } from "@repo/shared";
import { Hono } from "hono";
import { env } from "../../env";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getLayerizeBillingOfferStatus } from "../../lib/layerize-billing";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, getGenerationIdempotencyKey } from "./helpers";

const decomposeRoute = new Hono()
  .get("/offer", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }
    return ok(c, await getLayerizeBillingOfferStatus(session.user.id));
  })
  .post("/", zValidator("json", decomposeImageRequestSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;

    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image decompose is not configured");
    }

    const data = c.req.valid("json");
    const model = data.model ?? "seedream-5-pro";
    if (model === "seedream-5-pro" && data.textMode !== undefined) {
      return errors.badRequest(c, "textMode is supported only by Bria AD Delayer");
    }
    if (model === "bria-ad-delayer" && data.mode !== undefined) {
      return errors.badRequest(c, "mode is supported only by Seedream Layerize");
    }

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    // Security: imageUrl must be served from our CDN. Prevents SSRF (the
    // worker-side fetch path) and cross-project access (user A using user B's
    // CDN URL with their own projectId).
    const cdnPrefix = `https://${env.R2_CDN_DOMAIN}/`;
    if (!data.imageUrl.startsWith(cdnPrefix)) {
      return err(
        c,
        400,
        "imageUrl must reference a CDN-hosted image",
        ERROR_CODES.INVALID_IMAGE_URL,
      );
    }

    try {
      const task = await submitGenerationTask(
        {
          type: "image_decompose",
          userId: session.user.id,
          projectId: data.projectId,
          aiService,
          request: { ...data, model },
        },
        { idempotencyKey: getGenerationIdempotencyKey(c) },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }
      const message = error instanceof Error ? error.message : "Failed to submit decompose task";
      return errors.internal(c, message);
    }
  });

export default decomposeRoute;

/**
 * AI Image Background Removal Route
 * POST /ai-images/remove-background
 *
 * Submits a background-removal task to the generation queue and returns the
 * created task summary. The worker calls fal-ai/bria/background/remove and
 * the finalized PNG (with alpha) appears in aiImages + generation_tasks.results.
 */

import { zValidator } from "@hono/zod-validator";
import { removeBackgroundSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, getGenerationIdempotencyKey } from "./helpers";

const removeBackgroundRoute = new Hono().post(
  "/",
  zValidator("json", removeBackgroundSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;

    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI background removal is not configured");
    }

    const data = c.req.valid("json");

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    try {
      const task = await submitGenerationTask(
        {
          type: "image_background_remove",
          userId: session.user.id,
          projectId: data.projectId,
          aiService,
          request: data,
        },
        { idempotencyKey: getGenerationIdempotencyKey(c) },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }
      const message =
        error instanceof Error ? error.message : "Failed to submit background removal task";
      return errors.internal(c, message);
    }
  },
);

export default removeBackgroundRoute;

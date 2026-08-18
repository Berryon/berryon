/**
 * AI Image Upscale Route
 * POST /ai-images/upscale
 *
 * Submits an upscale task to the generation queue and returns the created
 * task summary. The worker later calls fal-ai/seedvr/upscale/image and the
 * finalized image appears in aiImages + generation_tasks.results.
 */

import { zValidator } from "@hono/zod-validator";
import { upscaleImageSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, getGenerationIdempotencyKey } from "./helpers";

const upscaleRoute = new Hono().post("/", zValidator("json", upscaleImageSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI image upscale is not configured");
  }

  const data = c.req.valid("json");

  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  try {
    const task = await submitGenerationTask(
      {
        type: "image_upscale",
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
    const message = error instanceof Error ? error.message : "Failed to submit upscale task";
    return errors.internal(c, message);
  }
});

export default upscaleRoute;

/**
 * POST /ai-images/remove-background queues fal-ai/bria/background/remove. The finalized
 * PNG with alpha appears in aiImages and generation_tasks.results.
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
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = removeBackgroundSchema.and(generationApprovalSchema);

const removeBackgroundRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  const { approvedMicroUsd, ...data } = c.req.valid("json");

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
      { idempotencyKey: getGenerationIdempotencyKey(c), approvedMicroUsd, approvalIsCap: true },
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
});

export default removeBackgroundRoute;

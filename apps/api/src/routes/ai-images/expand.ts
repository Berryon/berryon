/**
 * AI Image Expand Route
 * POST /ai-images/expand
 *
 * Submits an outpaint/expand task to the generation queue. The worker runs the
 * fixed product default expand model recorded on the task.
 */

import { zValidator } from "@hono/zod-validator";
import { expandImageSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = expandImageSchema.and(generationApprovalSchema);

const expandRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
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
        type: "image_expand",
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
    const message = error instanceof Error ? error.message : "Failed to submit expand task";
    return errors.internal(c, message);
  }
});

export default expandRoute;

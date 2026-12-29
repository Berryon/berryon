/**
 * POST /ai-images/vectorize queues fal-ai/recraft/vectorize. The sanitized SVG
 * appears in aiImages and generation_tasks.results.
 */

import { zValidator } from "@hono/zod-validator";
import { vectorizeImageSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = vectorizeImageSchema.and(generationApprovalSchema);

const vectorizeRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  if (!isSelfHostMode() && !aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI vectorization is not configured");
  }

  const { approvedMicroUsd, ...data } = c.req.valid("json");

  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  try {
    const task = await submitGenerationTask(
      {
        type: "image_vectorize",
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
    const message = error instanceof Error ? error.message : "Failed to submit vectorize task";
    return errors.internal(c, message);
  }
});

export default vectorizeRoute;

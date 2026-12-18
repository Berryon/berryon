/**
 * AI Video Edit Route
 * POST /ai-images/edit-video
 */

import { zValidator } from "@hono/zod-validator";
import { editVideoSchema, getVideoModelConfig } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = editVideoSchema.and(generationApprovalSchema);

const editVideoRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  const { approvedMicroUsd, ...data } = c.req.valid("json");
  const modelConfig = getVideoModelConfig(data.model);

  if (!modelConfig.supportsVideoEdit) {
    return errors.badRequest(c, `Model ${modelConfig.name} does not support video editing`);
  }

  if (!modelConfig.supportedResolutions?.includes(data.resolution)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support resolution ${data.resolution}`,
    );
  }

  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  try {
    const task = await submitGenerationTask(
      {
        type: "video_edit",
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

    const message = error instanceof Error ? error.message : "Failed to submit video edit task";
    return errors.internal(c, message);
  }
});

export default editVideoRoute;

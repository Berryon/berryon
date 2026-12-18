/**
 * POST /ai-images/decompose queues layer extraction. The worker stores layers in R2
 * and publishes them through aiImages and generation_tasks.results.
 */

import { zValidator } from "@hono/zod-validator";
import { decomposeImageRequestSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = decomposeImageRequestSchema.and(generationApprovalSchema);

const decomposeRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  const { approvedMicroUsd, ...data } = c.req.valid("json");
  const model = data.model ?? "nano-banana-3";
  if (model !== "bria-ad-delayer" && data.textMode !== undefined) {
    return errors.badRequest(c, "textMode is supported only by Bria AD Delayer");
  }
  if (model === "bria-ad-delayer" && data.mode !== undefined) {
    return errors.badRequest(c, "mode is supported only by Nano Banana 3 and Seedream Layerize");
  }

  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  try {
    const task = await submitGenerationTask(
      {
        type: "image_decompose",
        userId: session.user.id,
        projectId: data.projectId,
        aiService,
        request: { ...data, model },
      },
      { idempotencyKey: getGenerationIdempotencyKey(c), approvedMicroUsd, approvalIsCap: true },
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

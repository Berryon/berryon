import { zValidator } from "@hono/zod-validator";
import { marketingVideoGenerateSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit } from "../ai-images/helpers";

export default new Hono().post("/", zValidator("json", marketingVideoGenerateSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;
  try {
    const task = await submitGenerationTask(
      {
        type: "video_generate",
        userId: session.user.id,
        projectId: null,
        aiService: c.var.aiService,
        source: "marketing_tool",
        metadata: { marketingTool: { toolSlug: "model-generator" } },
        request: c.req.valid("json"),
      },
      { idempotencyKey: c.req.header("idempotency-key") },
    );
    return ok(c, { task }, 201);
  } catch (error) {
    if (error instanceof GenerationTaskSubmissionError) {
      return err(c, error.status, error.message, error.code, undefined, error.details);
    }
    return errors.internal(c, "Failed to submit video generation");
  }
});

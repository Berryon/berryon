/**
 * AI Video Edit Route
 * POST /ai-images/edit-video
 */

import { zValidator } from "@hono/zod-validator";
import { editVideoSchema, getVideoModelConfig, mediaReferenceSchema } from "@repo/shared";
import { Hono } from "hono";
import { z } from "zod";
import { getTaskQuote } from "../../lib/generation-task-pricing";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { refreshPricingTariffsIfStale } from "../../lib/pricing-tariffs-loader";
import { err, errors, ok } from "../../lib/response";
import { inspectToolClip, videoToolChoices } from "../../lib/video-tools";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = editVideoSchema.and(generationApprovalSchema);

const quoteSchema = z.object({
  projectId: z.guid(),
  videoUrl: mediaReferenceSchema,
  tool: z.enum(["extend", "edit", "upscale"]),
});
const editVideoRoute = new Hono()
  .post("/quote", zValidator("json", quoteSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const limit = checkAIRateLimit(c, session.user.id);
    if (limit) return limit;
    const { videoUrl, projectId, tool } = c.req.valid("json");
    try {
      await assertMediaResourceAccess(session.user.id, [videoUrl]);
      const clip = await inspectToolClip(videoUrl);
      const runtime = { tariffs: await refreshPricingTariffsIfStale(), nowMs: Date.now() };
      const choices = await Promise.all(
        videoToolChoices(clip, projectId, tool).map(async (input) => ({
          input,
          approvedMicroUsd:
            (await getTaskQuote({ type: "video_edit", request: input }, runtime))?.microUsd ?? 0,
        })),
      );
      return ok(c, { source: clip.source, choices });
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError)
        return err(c, error.status, error.message, error.code);
      throw error;
    }
  })
  .post("/", zValidator("json", requestSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;

    const { approvedMicroUsd, ...data } = c.req.valid("json");
    if (data.model === "happy-horse") {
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
        {
          idempotencyKey: getGenerationIdempotencyKey(c),
          approvedMicroUsd,
          approvalIsCap: data.model === "happy-horse",
        },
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

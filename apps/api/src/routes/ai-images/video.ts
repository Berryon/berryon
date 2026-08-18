/**
 * AI Video Generation Route
 * POST /ai-images/video
 */

import { zValidator } from "@hono/zod-validator";
import { generateVideoSchema, getVideoModelConfig } from "@repo/shared";
import { Hono } from "hono";
import { compileGenerationContext } from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, getGenerationIdempotencyKey } from "./helpers";

const videoRoute = new Hono().post("/", zValidator("json", generateVideoSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI video generation is not configured");
  }

  const data = c.req.valid("json");
  const {
    projectId,
    prompt,
    aspectRatio,
    model,
    duration,
    referenceImages,
    resolution,
    videoInputMode,
    startImage,
    endImage,
  } = data;
  const modelConfig = getVideoModelConfig(model);

  if (!modelConfig.supportedDurations.includes(duration)) {
    return errors.badRequest(c, `Model ${modelConfig.name} does not support duration ${duration}`);
  }

  if (!modelConfig.supportedAspectRatios.includes(aspectRatio)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support aspect ratio ${aspectRatio}`,
    );
  }

  if ((referenceImages?.length ?? 0) > (modelConfig.maxReferenceImages ?? 1)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support multiple reference images`,
    );
  }

  const usesStartEndFrames = videoInputMode === "start-end" || Boolean(endImage);
  if (usesStartEndFrames && !modelConfig.supportsStartEndFrames) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support start/end frame generation`,
    );
  }
  if (usesStartEndFrames && (!startImage || !endImage)) {
    return errors.badRequest(c, "Start/end frame generation requires both startImage and endImage");
  }
  if (usesStartEndFrames && referenceImages?.length) {
    return errors.badRequest(c, "Start/end frame generation cannot include referenceImages");
  }

  if (resolution && !modelConfig.supportedResolutions?.includes(resolution)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support resolution ${resolution}`,
    );
  }

  // Rate limiting
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  const moodboardContext = data.moodboardId
    ? await loadMoodboardContext(session.user.id, data.moodboardId)
    : null;
  if (data.moodboardId && !moodboardContext) {
    return errors.notFound(c, "Moodboard not found");
  }

  const compiled = compileGenerationContext({
    prompt,
    referenceImages,
    moodboardContext,
    referenceLimit: modelConfig.maxReferenceImages ?? 1,
    applyMoodboardReferences: !usesStartEndFrames,
  });

  try {
    const task = await submitGenerationTask(
      {
        type: "video_generate",
        userId: session.user.id,
        projectId,
        aiService,
        request: {
          projectId,
          prompt: compiled.prompt,
          aspectRatio,
          model,
          duration,
          referenceImages: compiled.referenceImages,
          videoInputMode,
          startImage,
          endImage,
          resolution,
        },
        metadata: compiled.metadata,
      },
      { idempotencyKey: getGenerationIdempotencyKey(c) },
    );

    return ok(c, { task }, 201);
  } catch (error) {
    if (error instanceof GenerationTaskSubmissionError) {
      return err(c, error.status, error.message, error.code, undefined, error.details);
    }

    const message = error instanceof Error ? error.message : "Failed to submit generation task";
    return errors.internal(c, message);
  }
});

export default videoRoute;

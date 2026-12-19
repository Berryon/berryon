/**
 * AI Video Generation Route
 * POST /ai-images/video
 */

import { zValidator } from "@hono/zod-validator";
import { generateVideoSchema } from "@repo/shared";
import { Hono } from "hono";
import { resolveApiVideoModelConfig } from "../../lib/catalog-video-model";
import { compileGenerationContext } from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { assertVideoGenerationParameters } from "../../lib/generation-task-service-helpers";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { preloadPricingTariffsForCatalog } from "../../lib/pricing-catalog-preload";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const requestSchema = generateVideoSchema.and(generationApprovalSchema);

const videoRoute = new Hono().post(
  "/",
  preloadPricingTariffsForCatalog,
  zValidator("json", requestSchema, (result, c) => {
    if (!result.success) {
      return err(
        c,
        400,
        "Invalid video parameters",
        "INVALID_VIDEO_PARAMETERS",
        result.error.issues,
      );
    }
  }),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;

    const data = c.req.valid("json");
    const {
      projectId,
      prompt,
      aspectRatio,
      model,
      duration,
      referenceImages,
      referenceVideos,
      referenceAudios,
      referenceVideoSeconds,
      referenceAudioSeconds,
      resolution,
      videoInputMode,
      generateAudio,
      startImage,
      endImage,
      audio,
    } = data;
    const modelConfig = resolveApiVideoModelConfig(model);
    if (!modelConfig) {
      return err(
        c,
        400,
        `Video model ${model} is not available`,
        "INVALID_VIDEO_PARAMETERS",
        undefined,
        { model, field: "model" },
      );
    }
    // VI05: reject an explicit audio switch for models that cannot express it
    // instead of silently dropping it on the way to the provider.
    const audioFlag = generateAudio ?? audio;
    if (audioFlag !== undefined && !modelConfig.supportsAudio) {
      return err(
        c,
        400,
        `Model ${modelConfig.name} does not support audio generation`,
        "INVALID_VIDEO_PARAMETERS",
        undefined,
        { model, field: "audio" },
      );
    }

    const usesFrames = videoInputMode === "start-end" || Boolean(startImage || endImage);
    try {
      assertVideoGenerationParameters(data, undefined, { skipPauseCheck: true });
    } catch (error) {
      if (!(error instanceof GenerationTaskSubmissionError)) throw error;
      return err(c, error.status, error.message, error.code, undefined, error.details);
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
      applyMoodboardReferences: !usesFrames,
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
            ...(referenceVideos ? { referenceVideos } : {}),
            ...(referenceAudios ? { referenceAudios } : {}),
            ...(referenceVideoSeconds ? { referenceVideoSeconds } : {}),
            ...(referenceAudioSeconds ? { referenceAudioSeconds } : {}),
            videoInputMode,
            startImage,
            endImage,
            resolution,
            ...(generateAudio === undefined ? {} : { generateAudio }),
            ...(audio === undefined ? {} : { audio }),
          },
          metadata: compiled.metadata,
        },
        {
          idempotencyKey: getGenerationIdempotencyKey(c),
          approvedMicroUsd: data.approvedMicroUsd,
          approvalIsCap: true,
        },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }

      const message = error instanceof Error ? error.message : "Failed to submit generation task";
      return errors.internal(c, message);
    }
  },
);

export default videoRoute;

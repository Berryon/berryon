/**
 * AI Image Generation Route
 * POST /ai-images/generate
 */

import { zValidator } from "@hono/zod-validator";
import { type AIModel, generateImageSchema, getImageModelConfig } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit } from "./helpers";

const generateRoute = new Hono().post("/", zValidator("json", generateImageSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  if (!aiService.isConfigured()) {
    return errors.serviceUnavailable(c, "AI image generation is not configured");
  }

  const data = c.req.valid("json");
  const { projectId, prompt, negativePrompt, aspectRatio, imageSize, model, numberOfImages } = data;

  const modelConfig = getImageModelConfig(model as AIModel);
  const imageCount = numberOfImages || 1;

  if (!modelConfig.supportedSizes.includes(imageSize)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support image size ${imageSize}`,
    );
  }

  if (!modelConfig.supportedAspectRatios.includes(aspectRatio)) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} does not support aspect ratio ${aspectRatio}`,
    );
  }

  // Validate numberOfImages against model limit
  if (imageCount > modelConfig.maxImages) {
    return errors.badRequest(
      c,
      `Model ${modelConfig.name} supports at most ${modelConfig.maxImages} images per request`,
    );
  }

  // Reject batch requests for models that don't support num_images
  if (!modelConfig.supportsN && imageCount > 1) {
    return errors.badRequest(c, `Model ${modelConfig.name} does not support batch generation`);
  }

  // Rate limiting
  const rateLimitError = checkAIRateLimit(c, session.user.id);
  if (rateLimitError) return rateLimitError;

  try {
    const task = await submitGenerationTask({
      type: "image_generate",
      userId: session.user.id,
      projectId,
      aiService,
      request: {
        projectId,
        prompt,
        negativePrompt,
        aspectRatio,
        imageSize,
        model,
        numberOfImages: imageCount,
        referenceImages: data.referenceImages,
      },
    });

    return ok(c, { task }, 201);
  } catch (error) {
    if (error instanceof GenerationTaskSubmissionError) {
      return err(c, error.status, error.message, error.code);
    }

    const message = error instanceof Error ? error.message : "Failed to submit generation task";
    return errors.internal(c, message);
  }
});

export default generateRoute;

import type { GenerateImage, MoodboardContext } from "@repo/shared";
/**
 * AI Image Generation Route
 * POST /ai-images/generate
 */

import { zValidator } from "@hono/zod-validator";
import {
  type AIModel,
  type AspectRatio,
  generateImageSchema,
  getImageModelConfig,
  resolveImageOutputCount,
  validateGifFrameDimensions,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { Hono } from "hono";
import {
  compileGenerationContext,
  stripEmbeddedImageData,
} from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema, getGenerationIdempotencyKey } from "./helpers";

const DIMENSION_ASPECT_RATIOS: readonly AspectRatio[] = [
  "1:1",
  "3:2",
  "2:3",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
];

function deriveAspectRatioFromDimensions(width: number, height: number): AspectRatio {
  const targetRatio = width / height;
  let bestRatio: AspectRatio = "1:1";
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of DIMENSION_ASPECT_RATIOS) {
    const [candidateWidth, candidateHeight] = candidate.split(":").map(Number);
    const candidateRatio = candidateWidth / candidateHeight;
    const distance = Math.abs(Math.log(targetRatio / candidateRatio));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestRatio = candidate;
    }
  }

  return bestRatio;
}

const requestSchema = generateImageSchema.and(generationApprovalSchema);

export function prepareFlowImageGeneration(data: GenerateImage) {
  const { projectId, prompt, negativePrompt, aspectRatio, imageSize, model, numberOfImages } = data;

  const modelConfig = getImageModelConfig(model as AIModel);
  if (
    (model === "ideogram-4.5" || model === "flux-3-image") &&
    (data.width !== undefined || data.height !== undefined)
  ) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support custom dimensions`,
      400,
      "BAD_REQUEST",
    );
  }
  if (model === "flux-3-image" && data.quality !== undefined) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support quality`,
      400,
      "BAD_REQUEST",
    );
  }
  // Preserve Seedream references for shared validation after the idempotent replay lookup.
  const referenceLimit =
    model === "seedream-5-pro" || model === "seedream-4.5"
      ? 14
      : (modelConfig.maxReferenceImages ?? 14);
  if ((data.referenceImages?.length ?? 0) > referenceLimit) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} supports at most ${referenceLimit} reference images`,
      400,
      "BAD_REQUEST",
    );
  }
  const imageCount = resolveImageOutputCount(modelConfig, numberOfImages || 1);
  let requestAspectRatio = aspectRatio;
  let requestWidth = data.width;
  let requestHeight = data.height;

  if (!modelConfig.supportedSizes.includes(imageSize)) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support image size ${imageSize}`,
      400,
      "BAD_REQUEST",
    );
  }

  if (
    !modelConfig.supportsCustomDimensions &&
    !modelConfig.supportedAspectRatios.includes(aspectRatio)
  ) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} does not support aspect ratio ${aspectRatio}`,
      400,
      "BAD_REQUEST",
    );
  }

  // Seedream's shared preflight validates counts after the idempotent replay lookup.
  if (model !== "seedream-5-pro") {
    if (imageCount > modelConfig.maxImages) {
      throw new GenerationTaskSubmissionError(
        `Model ${modelConfig.name} supports at most ${modelConfig.maxImages} images per request`,
        400,
        "BAD_REQUEST",
      );
    }

    if (!modelConfig.supportsN && !modelConfig.fixedOutputCount && imageCount > 1) {
      throw new GenerationTaskSubmissionError(
        `Model ${modelConfig.name} does not support batch generation`,
        400,
        "BAD_REQUEST",
      );
    }
  }

  // Quality: required when the model declares supportsQuality; silently
  // dropped for models that don't support it (so the field doesn't reach
  // the fal adapter for other models that would reject it).
  if (modelConfig.supportsQuality && !data.quality) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelConfig.name} requires quality`,
      400,
      "BAD_REQUEST",
    );
  }
  const quality = modelConfig.supportsQuality ? data.quality : undefined;

  // Custom dimensions: supportsCustomDimensions models accept either
  // `aspectRatio: "auto"` or a concrete W/H pair. Concrete dimensions run the
  // shared validator (same rules as the frontend component).
  if (modelConfig.supportsCustomDimensions) {
    if (aspectRatio === "auto") {
      requestAspectRatio = "auto";
      requestWidth = undefined;
      requestHeight = undefined;
    } else if (!data.width || !data.height) {
      throw new GenerationTaskSubmissionError(
        "width and height are required for this model",
        400,
        "BAD_REQUEST",
      );
    } else {
      const dimErr =
        data.outputFormat === "gif"
          ? validateGifFrameDimensions(data.width, data.height)
          : validateGptImage2Dimensions(data.width, data.height);
      if (dimErr) {
        throw new GenerationTaskSubmissionError(dimErr, 400, "BAD_REQUEST");
      }
      requestAspectRatio = deriveAspectRatioFromDimensions(data.width, data.height);
    }
  }

  return (moodboardContext: MoodboardContext | null) => {
    const displayPrompt = stripEmbeddedImageData(prompt).trim();
    const compiled = compileGenerationContext({
      model,
      prompt,
      negativePrompt,
      referenceImages: data.referenceImages,
      moodboardContext,
      referenceLimit,
    });
    const metadata = {
      ...compiled.metadata,
      ...(displayPrompt ? { displayPrompt } : {}),
    };
    return {
      type: "image_generate" as const,
      projectId,
      request: {
        projectId,
        prompt: compiled.prompt,
        negativePrompt: compiled.negativePrompt,
        aspectRatio: requestAspectRatio,
        imageSize,
        model,
        numberOfImages: imageCount,
        referenceImages: compiled.referenceImages,
        quality,
        width: requestWidth,
        height: requestHeight,
        outputFormat: data.outputFormat,
        background: modelConfig.supportsBackground ? data.background : undefined,
        editableSvg: data.editableSvg,
        frameCount: data.frameCount,
        frameDurationMs: data.frameDurationMs,
        midjourneyOptions:
          modelConfig.supportsRaw || modelConfig.supportsHd || modelConfig.supportsReferenceStrength
            ? {
                hd: Boolean(modelConfig.supportsHd && data.midjourneyOptions?.hd),
                raw: Boolean(modelConfig.supportsRaw && data.midjourneyOptions?.raw),
                referenceStrength: data.midjourneyOptions?.referenceStrength ?? 1,
              }
            : undefined,
        longImage: data.longImage,
      },
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    };
  };
}
const generateRoute = new Hono().post("/", zValidator("json", requestSchema), async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  const aiService = c.var.aiService;

  const data = c.req.valid("json");
  try {
    const prepare = prepareFlowImageGeneration(data);
    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    const moodboardContext = data.moodboardId
      ? await loadMoodboardContext(session.user.id, data.moodboardId)
      : null;
    if (data.moodboardId && !moodboardContext) {
      return errors.notFound(c, "Moodboard not found");
    }

    const task = await submitGenerationTask(
      { ...prepare(moodboardContext), userId: session.user.id, aiService },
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
});
export default generateRoute;

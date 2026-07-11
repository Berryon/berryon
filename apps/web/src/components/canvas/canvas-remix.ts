import type {
  AIModel,
  AspectRatio,
  GenerationTaskSummary,
  ImageQuality,
  ImageSize,
} from "@repo/shared";
import {
  extractImageTaskPayload,
  getImageModelConfig,
  taggedGeneratePayloadSchema,
  validateGptImage2Dimensions,
} from "@repo/shared";

export interface CanvasRemixDraft {
  sourceTaskId: string;
  sourceShapeId: string;
  prompt: string;
  negativePrompt?: string;
  model: AIModel;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  referenceImages: string[];
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

export type CanvasRemixDraftResult =
  | { ok: true; draft: CanvasRemixDraft }
  | { ok: false; reason: "not-generate" | "invalid-payload" | "unsupported-settings" };

function hasSupportedSettings(payload: {
  model: AIModel;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}): boolean {
  const model = getImageModelConfig(payload.model);
  if (!model.supportedSizes.includes(payload.imageSize)) return false;
  if (payload.numberOfImages > model.maxImages) return false;
  if (!model.supportsN && payload.numberOfImages > 1) return false;
  if (model.supportsQuality && !payload.quality) return false;

  if (model.supportsCustomDimensions) {
    if (payload.aspectRatio === "auto") {
      return payload.width === undefined && payload.height === undefined;
    }
    if (!payload.width || !payload.height) return false;
    return validateGptImage2Dimensions(payload.width, payload.height) === null;
  }

  return model.supportedAspectRatios.includes(payload.aspectRatio);
}

export function buildCanvasRemixDraft(
  task: GenerationTaskSummary,
  sourceShapeId: string,
): CanvasRemixDraftResult {
  if (task.type !== "image_generate") {
    return { ok: false, reason: "not-generate" };
  }

  let extracted: ReturnType<typeof extractImageTaskPayload>;
  try {
    extracted = extractImageTaskPayload(task.requestPayload);
  } catch {
    return { ok: false, reason: "invalid-payload" };
  }

  if (extracted.operation !== "generate") {
    return { ok: false, reason: "not-generate" };
  }

  const parsed = taggedGeneratePayloadSchema.safeParse(extracted);
  if (!parsed.success) {
    return { ok: false, reason: "invalid-payload" };
  }

  const payload = parsed.data.payload;
  if (!hasSupportedSettings(payload)) {
    return { ok: false, reason: "unsupported-settings" };
  }

  return {
    ok: true,
    draft: {
      sourceTaskId: task.id,
      sourceShapeId,
      prompt: payload.prompt,
      ...(payload.negativePrompt ? { negativePrompt: payload.negativePrompt } : {}),
      model: payload.model,
      aspectRatio: payload.aspectRatio,
      imageSize: payload.imageSize,
      numberOfImages: payload.numberOfImages,
      referenceImages: [...(payload.referenceImages ?? [])],
      ...(payload.quality ? { quality: payload.quality } : {}),
      ...(payload.width ? { width: payload.width } : {}),
      ...(payload.height ? { height: payload.height } : {}),
    },
  };
}

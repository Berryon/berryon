import {
  type AIModel,
  aspectRatioSchema,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  imageBackgroundSchema,
  imageSizeSchema,
  NANO_BANANA_3_MODEL_ID,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { getAgentImageSizes, resolveAgentImageRequestDefaults } from "./generation-defaults";

/** Validate the Agent's choices before submission; never infer an edit target or replace dimensions. */
export function resolveAgentImageParameters(model: AIModel, input: Record<string, unknown>) {
  const config = getImageModelConfig(model);
  if (config.longImage) {
    const size = imageSizeSchema.safeParse(input.imageSize ?? "1K");
    if (!size.success || (size.data !== "1K" && size.data !== "2K")) {
      throw invalid(
        "Kling Image 4.0 Long Image only supports 1K or 2K.",
        "KLING_LONG_IMAGE_RESOLUTION",
      );
    }
    if (input.width !== undefined || input.height !== undefined) {
      throw invalid(
        "Kling Image 4.0 Long Image does not accept width or height.",
        "KLING_LONG_IMAGE_DIMENSIONS",
      );
    }
    if (input.aspectRatio !== undefined && input.aspectRatio !== "1:1") {
      throw invalid(
        "Kling Image 4.0 Long Image does not support aspect ratio. Height follows the content.",
        "KLING_LONG_IMAGE_ASPECT",
      );
    }
    if (Number(input.numberOfImages ?? 1) !== 1) {
      throw invalid(
        "Kling Image 4.0 Long Image returns one image per request.",
        "KLING_LONG_IMAGE_COUNT",
      );
    }
    return { aspectRatio: "1:1" as const, numberOfImages: 1, imageSize: size.data };
  }
  const requestedCount = Number(input.numberOfImages ?? 1);
  if (
    input.numberOfImages !== undefined &&
    config.fixedOutputCount &&
    config.fixedOutputCount !== requestedCount
  ) {
    throw invalid(
      `Model ${model} always delivers ${config.fixedOutputCount} images. Use a compatible allowed model for the requested quantity, or explain the model constraint if the user selected it.`,
      "MODEL_IMAGE_COUNT_UNSUPPORTED",
    );
  }
  if (requestedCount > config.maxImages) {
    throw invalid(
      `Model ${model} accepts at most ${config.maxImages} images per call. Split requested variants across calls.`,
      "MODEL_IMAGE_COUNT_UNSUPPORTED",
    );
  }
  const supportedSizes = getAgentImageSizes(model);
  const defaultSize = supportedSizes.includes("1K") ? "1K" : supportedSizes[0];
  const size = imageSizeSchema.safeParse(input.imageSize ?? defaultSize);
  if (!size.success || !supportedSizes.includes(size.data)) {
    throw invalid(
      `Model ${model} supports resolution tiers: ${supportedSizes.join(", ")}. Choose a supported imageSize.`,
      "MODEL_IMAGE_SIZE_UNSUPPORTED",
    );
  }
  if (model === NANO_BANANA_3_MODEL_ID && size.data === "8K" && requestedCount > 1) {
    throw invalid(
      "Nano Banana 3 8K supports one image per call. Request 1 image at 8K or use 1K-4K for batches.",
      "MODEL_IMAGE_COUNT_UNSUPPORTED",
    );
  }
  let background: "auto" | "transparent" | "opaque" | undefined;
  if (input.background !== undefined) {
    if (!config.supportsBackground) {
      throw invalid(
        `Model ${model} does not support background transparency mode. Omit background or switch to nano-banana-3.`,
        "MODEL_BACKGROUND_UNSUPPORTED",
      );
    }
    const parsedBackground = imageBackgroundSchema.safeParse(input.background);
    if (!parsedBackground.success) {
      throw invalid("background must be auto, transparent, or opaque.", "MODEL_BACKGROUND_INVALID");
    }
    background = parsedBackground.data;
  }
  const ratio = aspectRatioSchema.safeParse(input.aspectRatio ?? "1:1");
  if (
    !ratio.success ||
    (!config.supportsCustomDimensions && !config.supportedAspectRatios.includes(ratio.data))
  ) {
    throw invalid(
      `Model ${model} does not support that aspect ratio. Use inspect_image for compatible parameters.`,
      "MODEL_IMAGE_RATIO_UNSUPPORTED",
    );
  }
  const hasDimensions = input.width !== undefined || input.height !== undefined;
  if (hasDimensions) {
    if (!config.supportsCustomDimensions) {
      throw invalid(
        `Model ${model} only accepts fixed aspect ratios; omit width and height.`,
        "MODEL_IMAGE_DIMENSIONS_UNSUPPORTED",
      );
    }
    if (
      typeof input.width !== "number" ||
      typeof input.height !== "number" ||
      validateGptImage2Dimensions(input.width, input.height)
    ) {
      throw invalid(
        "Provide both width and height: positive integer multiples of 16, maximum edge 3840, 655360–8294400 total pixels, maximum aspect ratio 3:1. Use inspect_image to calculate legal dimensions.",
        "MODEL_IMAGE_DIMENSIONS_INVALID",
      );
    }
    if (ratio.data === "auto") {
      throw invalid(
        "Explicit dimensions cannot be combined with aspectRatio auto. Use the fixed aspectRatio returned by inspect_image.",
        "MODEL_IMAGE_RATIO_UNSUPPORTED",
      );
    }
  }
  if (
    config.supportsCustomDimensions &&
    ratio.data !== "auto" &&
    !getDefaultGptImage2Dimensions(ratio.data)
  ) {
    throw invalid(
      "That aspect ratio cannot be represented by this model. Use inspect_image to find legal dimensions and review the approximation before generating.",
      "MODEL_IMAGE_RATIO_UNSUPPORTED",
    );
  }
  if (config.supportsCustomDimensions && ratio.data === "auto" && size.data !== "1K") {
    throw invalid(
      "Custom-dimension models require a fixed ratio or explicit width and height for 2K/4K output so the output size can be quoted accurately. Use inspect_image for legal dimensions.",
      "MODEL_IMAGE_DIMENSIONS_REQUIRED",
    );
  }
  const defaults = resolveAgentImageRequestDefaults(model, ratio.data, requestedCount, {
    imageSize: size.data,
  });
  return {
    ...defaults,
    imageSize: size.data,
    ...(background ? { background } : {}),
    ...(hasDimensions ? { width: input.width as number, height: input.height as number } : {}),
  };
}

function invalid(message: string, code: string) {
  return new GenerationTaskSubmissionError(message, 400, code);
}

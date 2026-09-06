type FalOrdinaryImageConfig = {
  endpoint: string;
  editEndpoint?: string;
  sizeMode: "resolution-string" | "custom-dimensions" | "gpt-image-enum" | "custom-wh";
  supportsNumImages: boolean;
  defaults?: Readonly<Record<string, unknown>>;
  seedreamTargetPixels?: number;
};

export const FAL_ORDINARY_IMAGE_MODEL_CONFIGS = {
  "nano-banana-2": {
    endpoint: "fal-ai/nano-banana-2",
    editEndpoint: "fal-ai/nano-banana-2/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "nano-banana-pro": {
    endpoint: "fal-ai/nano-banana-pro",
    editEndpoint: "fal-ai/nano-banana-pro/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "seedream-4.5": {
    endpoint: "fal-ai/bytedance/seedream/v4.5/text-to-image",
    editEndpoint: "fal-ai/bytedance/seedream/v4.5/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
    seedreamTargetPixels: 5_600_000,
  },
  "seedream-5-lite": {
    endpoint: "fal-ai/bytedance/seedream/v5/lite/text-to-image",
    editEndpoint: "fal-ai/bytedance/seedream/v5/lite/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
    seedreamTargetPixels: 4_500_000,
  },
  "flux-2-pro": {
    endpoint: "fal-ai/flux-2-pro",
    editEndpoint: "fal-ai/flux-2-pro/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    defaults: { output_format: "png" },
  },
  "gpt-image-1.5": {
    endpoint: "fal-ai/gpt-image-1.5",
    editEndpoint: "fal-ai/gpt-image-1.5/edit",
    sizeMode: "gpt-image-enum",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2": {
    endpoint: "openai/gpt-image-2",
    editEndpoint: "openai/gpt-image-2/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
} as const satisfies Record<string, FalOrdinaryImageConfig>;

export type FalOrdinaryImageModel = keyof typeof FAL_ORDINARY_IMAGE_MODEL_CONFIGS;

export type FalOrdinaryImageRequest = {
  model: string;
  prompt: string;
  aspectRatio: string;
  imageSize: string;
  numberOfImages: number;
  referenceImages?: readonly string[];
  quality?: string;
  width?: number;
  height?: number;
};

export type FalOrdinaryImageSubmission = {
  endpoint: string;
  mode: "text-to-image" | "reference-image-edit";
  input: Record<string, unknown>;
};

export type FalOrdinaryImageOutput = {
  sourceUrl: string;
  contentType: string | null;
  width: number | null;
  height: number | null;
  index: number;
};

const IMAGE_SIZE_PIXELS: Record<string, number> = {
  "0.5K": 512,
  "1K": 1024,
  "2K": 2048,
  "3K": 3072,
};

const GPT_IMAGE_RATIO_TO_SIZE: Record<string, string> = {
  "1:1": "1024x1024",
  "3:2": "1536x1024",
  "2:3": "1024x1536",
};

const MAX_REFERENCE_IMAGES = 14;
const MAX_OUTPUT_IMAGES = 4;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value;
}

function requiredPositiveInteger(value: unknown, field: string): number {
  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error(`${field} must be a positive integer`);
  }
  return Number(value);
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(value);
}

function getFalOrdinaryImageConfig(model: string): FalOrdinaryImageConfig {
  const config = FAL_ORDINARY_IMAGE_MODEL_CONFIGS[model as FalOrdinaryImageModel];
  if (!config) throw new Error(`Unknown fal ordinary image model: ${model}`);
  return config;
}

export function getFalOrdinaryImageEndpoint(model: string): string {
  return getFalOrdinaryImageConfig(model).endpoint;
}

export function getFalOrdinaryImageEditEndpoint(model: string): string {
  const config = getFalOrdinaryImageConfig(model);
  if (!config.editEndpoint) {
    throw new Error(`Model ${model} does not support image-to-image on fal.ai`);
  }
  return config.editEndpoint;
}

export function buildFalOrdinaryImageSubmission(
  request: FalOrdinaryImageRequest,
): FalOrdinaryImageSubmission {
  const config = getFalOrdinaryImageConfig(request.model);
  const prompt = requiredString(request.prompt, "prompt");
  const aspectRatio = requiredString(request.aspectRatio, "aspectRatio");
  const imageSize = requiredString(request.imageSize, "imageSize");
  const numberOfImages = requiredPositiveInteger(request.numberOfImages, "numberOfImages");

  if (numberOfImages > MAX_OUTPUT_IMAGES) {
    throw new Error(`numberOfImages must be between 1 and ${MAX_OUTPUT_IMAGES}`);
  }
  if (!config.supportsNumImages && numberOfImages !== 1) {
    throw new Error(`fal model ${request.model} does not support batch generation`);
  }

  const referenceImages = request.referenceImages;
  if (referenceImages !== undefined) {
    if (!Array.isArray(referenceImages) || referenceImages.length > MAX_REFERENCE_IMAGES) {
      throw new Error(`referenceImages must contain at most ${MAX_REFERENCE_IMAGES} URLs`);
    }
    for (const [index, reference] of referenceImages.entries()) {
      if (typeof reference !== "string" || !isHttpUrl(reference)) {
        throw new Error(`referenceImages[${index}] must be an HTTP(S) URL`);
      }
    }
  }

  if (request.quality !== undefined) {
    if (!isQuality(request.quality)) throw new Error("quality must be low, medium, or high");
  }

  const hasReferences = referenceImages !== undefined && referenceImages.length > 0;
  const endpoint = hasReferences ? getFalOrdinaryImageEditEndpoint(request.model) : config.endpoint;
  const input: Record<string, unknown> = {
    prompt,
    ...config.defaults,
  };

  switch (config.sizeMode) {
    case "resolution-string":
      input.resolution = imageSize;
      input.aspect_ratio = aspectRatio;
      break;
    case "custom-dimensions":
      input.image_size = calculateDimensions(aspectRatio, imageSize, config.seedreamTargetPixels);
      break;
    case "gpt-image-enum":
      input.image_size = GPT_IMAGE_RATIO_TO_SIZE[aspectRatio] ?? "1024x1024";
      if (request.quality !== undefined) input.quality = request.quality;
      break;
    case "custom-wh":
      input.image_size =
        aspectRatio === "auto"
          ? "auto"
          : {
              width:
                request.width === undefined
                  ? 1024
                  : requiredPositiveInteger(request.width, "width"),
              height:
                request.height === undefined
                  ? 1024
                  : requiredPositiveInteger(request.height, "height"),
            };
      if (request.quality !== undefined) input.quality = request.quality;
      break;
  }

  if (config.supportsNumImages) input.num_images = numberOfImages;
  if (hasReferences) input.image_urls = [...referenceImages];
  if (request.model === "nano-banana-2" && !hasReferences) {
    input.limit_generations = true;
  }

  return {
    endpoint,
    mode: hasReferences ? "reference-image-edit" : "text-to-image",
    input,
  };
}

function isQuality(value: string): value is "low" | "medium" | "high" {
  return value === "low" || value === "medium" || value === "high";
}

function calculateDimensions(
  aspectRatio: string,
  imageSize: string,
  seedreamTargetPixels?: number,
): { width: number; height: number } {
  if (seedreamTargetPixels !== undefined) {
    const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
    if (!wRatio || !hRatio) {
      const side = Math.round(Math.sqrt(seedreamTargetPixels));
      return { width: roundEven(side), height: roundEven(side) };
    }

    const height = Math.sqrt((seedreamTargetPixels * hRatio) / wRatio);
    const width = (height * wRatio) / hRatio;
    return { width: roundEven(width), height: roundEven(height) };
  }

  const baseSize = IMAGE_SIZE_PIXELS[imageSize] || 1024;
  const [wRatio, hRatio] = aspectRatio.split(":").map(Number);
  if (!wRatio || !hRatio) return { width: baseSize, height: baseSize };
  if (wRatio >= hRatio) {
    return { width: baseSize, height: Math.round((baseSize * hRatio) / wRatio) };
  }
  return { width: Math.round((baseSize * wRatio) / hRatio), height: baseSize };
}

function roundEven(value: number): number {
  return 2 * Math.round(value / 2);
}

export function parseFalOrdinaryImageSubmissionResponse(value: unknown): {
  providerRequestId: string;
} {
  if (!isRecord(value)) throw new Error("fal submission response must be an object");
  return { providerRequestId: requiredString(value.request_id, "request_id") };
}

export function parseFalOrdinaryImageQueueStatus(
  value: unknown,
): "queued" | "in_progress" | "completed" {
  if (!isRecord(value)) throw new Error("fal status response must be an object");
  if (value.status === "IN_QUEUE") return "queued";
  if (value.status === "IN_PROGRESS") return "in_progress";
  if (value.status === "COMPLETED") return "completed";
  throw new Error("fal status response contains an unknown status");
}

export function parseFalOrdinaryImageResult(value: unknown): FalOrdinaryImageOutput[] {
  if (!isRecord(value) || !Array.isArray(value.images) || value.images.length === 0) {
    throw new Error("fal result must contain at least one image");
  }

  return value.images.map((image, index) => {
    if (!isRecord(image) || typeof image.url !== "string" || !isHttpUrl(image.url)) {
      throw new Error(`fal image ${index} URL is invalid`);
    }
    return {
      sourceUrl: image.url,
      contentType: typeof image.content_type === "string" ? image.content_type : null,
      width: positiveNumberOrNull(image.width),
      height: positiveNumberOrNull(image.height),
      index,
    };
  });
}

function positiveNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Inpaint is the existing image-edit channel with an original and a white-region mask. */
export function buildFalInpaintSubmission(request: {
  prompt: string;
  imageData: string;
  maskData: string;
}): FalOrdinaryImageSubmission {
  const prompt = requiredString(request.prompt, "prompt");
  for (const [field, value] of [
    ["imageData", request.imageData],
    ["maskData", request.maskData],
  ]) {
    const url = new URL(requiredString(value, field));
    if (!isHttpUrl(value) || url.username || url.password)
      throw new Error(`${field} must be a safe HTTP(S) URL`);
  }
  return {
    endpoint: getFalOrdinaryImageEditEndpoint("nano-banana-2"),
    mode: "reference-image-edit",
    input: {
      prompt: `The first image is the original. The second image is a mask where white areas indicate the region to edit. Edit ONLY the masked (white) region in the original image: ${prompt}. Keep everything outside the masked region exactly the same.`,
      image_urls: [request.imageData, request.maskData],
      aspect_ratio: "auto",
      output_format: "png",
    },
  };
}

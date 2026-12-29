type FalOrdinaryImageConfig = {
  endpoint: string;
  editEndpoint?: string;
  sizeMode: "resolution-string" | "custom-dimensions" | "custom-wh";
  supportsNumImages: boolean;
  defaults?: Readonly<Record<string, unknown>>;
  seedreamTargetPixels?: Readonly<Record<string, number>>;
  maxReferenceImages?: number;
  /** Provider cap when it exceeds Berryon's default 4-image output cap. */
  maxOutputImages?: number;
  /** Provider supports animated GIF output (text-to-image only). */
  supportsGif?: boolean;
};

export const FAL_ORDINARY_IMAGE_MODEL_CONFIGS = {
  "nano-banana-3": {
    endpoint: "google/nano-banana-3",
    editEndpoint: "google/nano-banana-3/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    maxReferenceImages: 14,
    defaults: {
      output_format: "png",
      thinking_level: "medium",
      enable_web_search: false,
      limit_generations: true,
    },
  },
  "nano-banana-2": {
    endpoint: "fal-ai/nano-banana-2",
    editEndpoint: "fal-ai/nano-banana-2/edit",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "nano-banana-2.1": {
    endpoint: "google/nano-banana-2.1",
    editEndpoint: "google/nano-banana-2.1/edit",
    sizeMode: "resolution-string",
    supportsNumImages: false,
    maxReferenceImages: 14,
    defaults: {
      output_format: "png",
      num_images: 1,
      thinking_level: "medium",
      enable_web_search: false,
      limit_generations: true,
    },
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
    maxReferenceImages: 10,
    seedreamTargetPixels: { "2K": 5_600_000 },
  },
  "seedream-5-lite": {
    endpoint: "fal-ai/bytedance/seedream/v5/lite/text-to-image",
    editEndpoint: "fal-ai/bytedance/seedream/v5/lite/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
    maxReferenceImages: 10,
    seedreamTargetPixels: { "2K": 4_500_000, "3K": 8_500_000 },
  },
  "seedream-5-pro": {
    endpoint: "bytedance/seedream/v5/pro/text-to-image",
    editEndpoint: "bytedance/seedream/v5/pro/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    maxReferenceImages: 10,
    seedreamTargetPixels: { "1K": 1024 ** 2, "2K": 2048 ** 2 },
    defaults: { output_format: "png" },
  },
  "seedream-5.5": {
    endpoint: "bytedance/seedream/v5.5/text-to-image",
    editEndpoint: "bytedance/seedream/v5.5/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    maxReferenceImages: 10,
    seedreamTargetPixels: { "1K": 1024 ** 2, "2K": 2048 ** 2 },
    defaults: { output_format: "png" },
  },
  "kling-v4-image": {
    endpoint: "kling/v4/text-to-image",
    editEndpoint: "kling/v4/image-to-image",
    sizeMode: "resolution-string",
    supportsNumImages: true,
    maxReferenceImages: 10,
    defaults: { result_type: "single" },
  },
  "kling-v4-long-image": {
    endpoint: "kling/v4/long-image",
    editEndpoint: "kling/v4/long-image",
    sizeMode: "resolution-string",
    supportsNumImages: false,
    maxReferenceImages: 3,
  },
  "muse-image-2": {
    endpoint: "meta/muse-image-2",
    editEndpoint: "meta/muse-image-2/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    maxReferenceImages: 10,
    defaults: { output_format: "webp" },
  },
  "flux-3.1-image": {
    endpoint: "blackforestlabs/flux-3.1/text-to-image",
    editEndpoint: "blackforestlabs/flux-3.1/edit-image",
    sizeMode: "resolution-string",
    supportsNumImages: false,
    maxReferenceImages: 10,
    defaults: { output_format: "jpeg" },
  },
  "flux-3.1-image-fast": {
    endpoint: "blackforestlabs/flux-3.1/fast/text-to-image",
    editEndpoint: "blackforestlabs/flux-3.1/fast/edit-image",
    sizeMode: "resolution-string",
    supportsNumImages: false,
    maxReferenceImages: 10,
    defaults: { output_format: "jpeg" },
  },
  "flux-3-image-klein": {
    endpoint: "blackforestlabs/flux-3/klein/text-to-image",
    editEndpoint: "blackforestlabs/flux-3/klein/edit-image",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    maxReferenceImages: 10,
    defaults: { output_format: "png", enable_prompt_expansion: false },
  },
  "flux-2-pro": {
    endpoint: "fal-ai/flux-2-pro",
    editEndpoint: "fal-ai/flux-2-pro/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: false,
    defaults: { output_format: "png" },
  },
  "gpt-image-2": {
    endpoint: "openai/gpt-image-2",
    editEndpoint: "openai/gpt-image-2/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2.5-flare": {
    endpoint: "openai/gpt-image-2.5/flare/text-to-image",
    editEndpoint: "openai/gpt-image-2.5/flare/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2.5-sunburst": {
    endpoint: "openai/gpt-image-2.5/sunburst/text-to-image",
    editEndpoint: "openai/gpt-image-2.5/sunburst/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2.6-flare": {
    endpoint: "openai/gpt-image-2.6/flare/text-to-image",
    editEndpoint: "openai/gpt-image-2.6/flare/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    maxReferenceImages: 16,
    maxOutputImages: 10,
    supportsGif: true,
    defaults: { output_format: "png" },
  },
  "gpt-image-2.6-sunburst": {
    endpoint: "openai/gpt-image-2.6/sunburst/text-to-image",
    editEndpoint: "openai/gpt-image-2.6/sunburst/edit",
    sizeMode: "custom-wh",
    supportsNumImages: true,
    maxReferenceImages: 16,
    maxOutputImages: 10,
    supportsGif: true,
    defaults: { output_format: "png" },
  },
  "ideogram-4.5": {
    endpoint: "ideogram/v4.5",
    editEndpoint: "ideogram/v4.5/edit",
    sizeMode: "custom-dimensions",
    supportsNumImages: true,
    maxReferenceImages: 5,
  },
  "flux-3-image": {
    endpoint: "blackforestlabs/flux-3/text-to-image",
    editEndpoint: "blackforestlabs/flux-3/edit-image",
    sizeMode: "resolution-string",
    supportsNumImages: false,
    maxReferenceImages: 10,
  },
} as const satisfies Record<string, FalOrdinaryImageConfig>;

export type FalOrdinaryImageModel = keyof typeof FAL_ORDINARY_IMAGE_MODEL_CONFIGS;

export type FalOrdinaryImageRequest = {
  model: string;
  prompt: string;
  negativePrompt?: string;
  background?: "auto" | "transparent" | "opaque";
  editableSvg?: boolean;
  longImage?: {
    skill: "ecommerce" | "webpage";
    length?: "short" | "medium" | "long";
    webpageRoles?: readonly ("style" | "subject")[];
  };
  aspectRatio: string;
  imageSize: string;
  numberOfImages: number;
  referenceImages?: readonly string[];
  firstReferenceSize?: { width: number; height: number };
  quality?: string;
  width?: number;
  height?: number;
  outputFormat?: "png" | "gif";
  frameCount?: number;
  frameDurationMs?: number;
};

// Mirrors @repo/shared gif-output so generation-core stays platform independent.
const GIF_MIN_FRAME_COUNT = 2;
const GIF_MAX_FRAME_COUNT = 16;
const GIF_MIN_FRAME_DURATION_MS = 20;
const GIF_MAX_FRAME_DURATION_MS = 2000;
const GIF_FRAME_DURATION_STEP_MS = 10;
const GIF_DEFAULT_FRAME_COUNT = 9;
const GIF_TOTAL_PIXELS_MIN = 655_360;
const GIF_TOTAL_PIXELS_MAX = 8_294_400;

function validateGifFrameCount(frameCount: number | undefined): number {
  const value = frameCount ?? GIF_DEFAULT_FRAME_COUNT;
  if (!Number.isInteger(value) || value < GIF_MIN_FRAME_COUNT || value > GIF_MAX_FRAME_COUNT) {
    throw new Error(
      `frameCount must be an integer between ${GIF_MIN_FRAME_COUNT} and ${GIF_MAX_FRAME_COUNT}`,
    );
  }
  return value;
}

function validateGifFrameDuration(frameDurationMs: number | undefined): number | undefined {
  if (frameDurationMs === undefined) return undefined;
  if (
    !Number.isInteger(frameDurationMs) ||
    frameDurationMs < GIF_MIN_FRAME_DURATION_MS ||
    frameDurationMs > GIF_MAX_FRAME_DURATION_MS ||
    frameDurationMs % GIF_FRAME_DURATION_STEP_MS !== 0
  ) {
    throw new Error(
      `frameDurationMs must be a multiple of ${GIF_FRAME_DURATION_STEP_MS} between ${GIF_MIN_FRAME_DURATION_MS} and ${GIF_MAX_FRAME_DURATION_MS}`,
    );
  }
  return frameDurationMs;
}

function validateGifTotalPixels(size: { width: number; height: number }, frameCount: number): void {
  const totalPixels = size.width * size.height * frameCount;
  if (totalPixels < GIF_TOTAL_PIXELS_MIN || totalPixels > GIF_TOTAL_PIXELS_MAX) {
    throw new Error(
      `GIF output must stay between ${GIF_TOTAL_PIXELS_MIN} and ${GIF_TOTAL_PIXELS_MAX} total pixels (frames x width x height)`,
    );
  }
}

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
  "4K": 4096,
  "8K": 8192,
};

const IDEOGRAM_IMAGE_SIZES = {
  "1K": {
    "1:1": [1024, 1024],
    "3:2": [1248, 832],
    "2:3": [832, 1248],
    "3:4": [864, 1152],
    "4:3": [1152, 864],
    "4:5": [896, 1120],
    "5:4": [1120, 896],
    "9:16": [720, 1280],
    "16:9": [1280, 720],
  },
  "2K": {
    "1:1": [2048, 2048],
    "3:2": [2496, 1664],
    "2:3": [1664, 2496],
    "3:4": [1728, 2304],
    "4:3": [2304, 1728],
    "4:5": [1792, 2240],
    "5:4": [2240, 1792],
    "9:16": [1440, 2560],
    "16:9": [2560, 1440],
  },
} as const;

const FLUX3_ASPECT_RATIOS = new Set([
  "auto",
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
]);

const NANO_BANANA_ASPECT_RATIOS = new Set([...FLUX3_ASPECT_RATIOS, "1:4", "4:1", "1:8", "8:1"]);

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
  if (!Object.hasOwn(FAL_ORDINARY_IMAGE_MODEL_CONFIGS, model))
    throw new Error(`Unknown fal model: ${model}`);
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

function buildLongImageInput(request: FalOrdinaryImageRequest): Record<string, unknown> {
  const { longImage, referenceImages = [], imageSize, prompt } = request;
  if (!longImage || (imageSize !== "1K" && imageSize !== "2K")) {
    throw new Error("Kling long image requires a skill and 1K or 2K resolution");
  }
  if (
    request.aspectRatio !== "1:1" ||
    request.negativePrompt?.trim() ||
    request.quality ||
    request.width !== undefined ||
    request.height !== undefined ||
    request.outputFormat
  ) {
    throw new Error(
      "Kling long image does not accept aspect ratio, dimensions, negative prompt, quality or output format",
    );
  }
  const input: Record<string, unknown> = { prompt, skill: longImage.skill, resolution: imageSize };
  const roles = longImage.webpageRoles ?? [];
  if (longImage.skill === "ecommerce") {
    if (!longImage.length || roles.length || !referenceImages.length) {
      throw new Error("Kling ecommerce requires a length and 1 to 3 product images");
    }
    return { ...input, length: longImage.length, image_urls: [...referenceImages] };
  }
  if (
    longImage.skill !== "webpage" ||
    longImage.length ||
    roles.length !== referenceImages.length ||
    roles.length !== new Set(roles).size ||
    roles.some((role) => role !== "style" && role !== "subject")
  ) {
    throw new Error("Kling webpage requires one distinct style or subject role per image");
  }
  for (const [index, role] of roles.entries()) input[`${role}_image_url`] = referenceImages[index];
  return input;
}

export function buildFalOrdinaryImageSubmission(
  request: FalOrdinaryImageRequest,
): FalOrdinaryImageSubmission {
  const config = getFalOrdinaryImageConfig(request.model);
  const positive = requiredString(request.prompt, "prompt");
  const prompt = request.negativePrompt?.trim()
    ? `${positive}\n\nAvoid: ${request.negativePrompt}`
    : positive;
  const aspectRatio = requiredString(request.aspectRatio, "aspectRatio");
  const imageSize = requiredString(request.imageSize, "imageSize");
  const numberOfImages = requiredPositiveInteger(request.numberOfImages, "numberOfImages");

  const maxOutputImages = config.maxOutputImages ?? MAX_OUTPUT_IMAGES;
  if (numberOfImages > maxOutputImages) {
    throw new Error(`numberOfImages must be between 1 and ${maxOutputImages}`);
  }
  if (!config.supportsNumImages && numberOfImages !== 1) {
    throw new Error(`fal model ${request.model} does not support batch generation`);
  }

  const referenceImages = request.referenceImages;
  if (referenceImages !== undefined) {
    const maxReferenceImages = config.maxReferenceImages ?? MAX_REFERENCE_IMAGES;
    if (!Array.isArray(referenceImages) || referenceImages.length > maxReferenceImages) {
      throw new Error(`referenceImages must contain at most ${maxReferenceImages} URLs`);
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

  if (
    request.model === "kling-v4-image" &&
    (!["2K", "4K"].includes(imageSize) ||
      !["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9"].includes(aspectRatio))
  ) {
    throw new Error("Kling Image 4.0 resolution or aspect ratio is unsupported");
  }
  if (request.longImage && request.model !== "kling-v4-long-image")
    throw new Error("Unexpected long image options");
  if ((request.editableSvg || request.background) && request.model !== "nano-banana-3") {
    throw new Error("Background and editable SVG options require Nano Banana 3");
  }
  if (["nano-banana-2", "nano-banana-pro", "nano-banana-3"].includes(request.model)) {
    const length = Array.from(prompt).length;
    if (length < 3 || length > 50_000)
      throw new Error("Nano Banana prompt must be between 3 and 50000 characters");
  }
  if (request.model === "nano-banana-3") {
    if (request.editableSvg && request.background && request.background !== "auto") {
      throw new Error("Editable SVG manages layer transparency automatically");
    }
    if (
      !["1K", "2K", "4K", "8K"].includes(imageSize) ||
      !NANO_BANANA_ASPECT_RATIOS.has(aspectRatio)
    ) {
      throw new Error("Nano Banana 3 resolution or aspect ratio is unsupported");
    }
    if ((imageSize === "8K" || request.editableSvg) && numberOfImages !== 1) {
      throw new Error("Nano Banana 3 8K or editable SVG supports one image per request");
    }
  }
  const flux31 = request.model === "flux-3.1-image" || request.model === "flux-3.1-image-fast";
  if (
    flux31 &&
    (!["1K", "2K", "4K"].includes(imageSize) ||
      !FLUX3_ASPECT_RATIOS.has(aspectRatio) ||
      request.quality !== undefined)
  )
    throw new Error("Unsupported FLUX 3.1 settings");
  if (
    request.model === "muse-image-2" &&
    (!["1K", "2K"].includes(imageSize) ||
      !FLUX3_ASPECT_RATIOS.has(aspectRatio) ||
      request.quality !== undefined)
  )
    throw new Error("Unsupported Muse Image 2 settings");
  if (
    request.model === "flux-3-image-klein" &&
    (!["1K", "2K", "4K"].includes(imageSize) || !FLUX3_ASPECT_RATIOS.has(aspectRatio))
  ) {
    throw new Error("FLUX.3 Image Klein resolution or aspect ratio is unsupported");
  }
  if (request.model === "ideogram-4.5") {
    if (imageSize !== "1K" && imageSize !== "2K") {
      throw new Error("Ideogram 4.5 supports only 1K or 2K");
    }
    if (aspectRatio !== "auto" && !(aspectRatio in IDEOGRAM_IMAGE_SIZES[imageSize])) {
      throw new Error("Ideogram 4.5 aspect ratio is unsupported");
    }
    if (request.quality === undefined) throw new Error("Ideogram 4.5 quality is required");
  }
  if (request.model === "flux-3-image") {
    if (imageSize !== "1K") throw new Error("FLUX.3 Image supports only 1K");
    if (!FLUX3_ASPECT_RATIOS.has(aspectRatio)) {
      throw new Error("FLUX.3 Image aspect ratio is unsupported");
    }
    if (request.quality !== undefined) throw new Error("FLUX.3 Image does not support quality");
  }
  if (config.sizeMode === "custom-wh" && Array.from(prompt).length > 32_000) {
    throw new Error("GPT Image prompt must be at most 32000 characters");
  }
  if (request.model === "nano-banana-2.1") {
    // Product prompt budget keeps the fixed quote valid for generation and editing.
    if (prompt.length < 3 || prompt.length > 4000) {
      throw new Error("Nano Banana 2.1 prompt must be between 3 and 4000 characters");
    }
    if (imageSize !== "1K" && imageSize !== "2K" && imageSize !== "4K") {
      throw new Error("Nano Banana 2.1 supports only 1K, 2K, or 4K");
    }
    if (!NANO_BANANA_ASPECT_RATIOS.has(aspectRatio)) {
      throw new Error("Nano Banana 2.1 aspect ratio is unsupported");
    }
  }

  const hasReferences = referenceImages !== undefined && referenceImages.length > 0;
  const wantsGif = request.outputFormat === "gif";
  if (wantsGif && !config.supportsGif) {
    throw new Error(`fal model ${request.model} does not support GIF output`);
  }
  if (wantsGif && hasReferences) {
    throw new Error("GIF output is not supported for image edits");
  }
  if (wantsGif && numberOfImages !== 1) {
    throw new Error("GIF output supports one animation per request");
  }
  const endpoint = hasReferences ? getFalOrdinaryImageEditEndpoint(request.model) : config.endpoint;
  const mode = hasReferences ? "reference-image-edit" : "text-to-image";
  if (request.model === "kling-v4-long-image") {
    return { endpoint, mode, input: buildLongImageInput(request) };
  }
  if (request.editableSvg) {
    return {
      endpoint: "google/nano-banana-3/svg-layering",
      mode,
      input: {
        prompt,
        resolution: imageSize,
        aspect_ratio: aspectRatio,
        ...(hasReferences ? { image_urls: [...referenceImages] } : {}),
      },
    };
  }
  const input: Record<string, unknown> = {
    prompt,
    ...(request.background ? { background: request.background } : {}),
    ...config.defaults,
  };

  if (request.model === "ideogram-4.5") {
    input.quality = request.quality;
    if (hasReferences) {
      input.image_size = "auto";
    } else {
      const size = IDEOGRAM_IMAGE_SIZES[imageSize as "1K" | "2K"];
      const ratio = (aspectRatio === "auto" ? "1:1" : aspectRatio) as keyof typeof size;
      const [width, height] = size[ratio];
      input.image_size = { width, height };
      input.enable_prompt_expansion = false;
    }
  } else if (flux31) {
    input.resolution = imageSize.toLowerCase();
    input.aspect_ratio = aspectRatio;
  } else if (request.model === "flux-3-image") {
    input.resolution = "1k";
    input.aspect_ratio = aspectRatio;
    input.output_format = "png";
    input.enable_prompt_expansion = false;
  } else
    switch (config.sizeMode) {
      case "resolution-string":
        input.resolution = imageSize;
        input.aspect_ratio = aspectRatio;
        break;
      case "custom-dimensions":
        if (request.model === "muse-image-2" && hasReferences && aspectRatio === "auto") {
          const source = request.firstReferenceSize;
          if (source) {
            const ratio = source.width / source.height;
            if (ratio < 0.25 || ratio > 4)
              throw new Error("Muse Image 2 requires a reference ratio between 1:4 and 4:1");
            input.image_size = calculateDimensions(`${source.width}:${source.height}`, imageSize);
          }
          break;
        }
        if (request.model === "flux-3-image-klein" && hasReferences && aspectRatio === "auto") {
          const source = request.firstReferenceSize;
          if (source) {
            const size = calculateDimensions(`${source.width}:${source.height}`, imageSize);
            if (Math.min(size.width, size.height) < 256) {
              throw new Error(
                "FLUX.3 Image Klein needs a narrower aspect ratio or a larger output size",
              );
            }
            input.image_size = size;
          }
          break;
        }
        if (config.seedreamTargetPixels && !Object.hasOwn(config.seedreamTargetPixels, imageSize)) {
          throw new Error(`No seedream target pixels for ${request.model} at ${imageSize}`);
        }
        input.image_size = calculateDimensions(
          aspectRatio,
          imageSize,
          config.seedreamTargetPixels?.[imageSize],
        );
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

  if (wantsGif) {
    input.output_format = "gif";
    const frameCount = validateGifFrameCount(request.frameCount);
    const frameDurationMs = validateGifFrameDuration(request.frameDurationMs);
    input.frame_count = frameCount;
    if (frameDurationMs !== undefined) input.frame_duration_ms = frameDurationMs;
    if (!hasReferences) {
      const size = input.image_size;
      if (
        size &&
        typeof size === "object" &&
        "width" in size &&
        "height" in size &&
        typeof size.width === "number" &&
        typeof size.height === "number"
      ) {
        validateGifTotalPixels(size as { width: number; height: number }, frameCount);
      }
    }
  }

  if (config.supportsNumImages) input.num_images = numberOfImages;
  if (hasReferences) {
    if (request.model === "ideogram-4.5") {
      input.image_url = referenceImages[0];
      if (referenceImages.length > 1) input.reference_image_urls = referenceImages.slice(1);
      input.edit_precision = "high";
    } else {
      input.image_urls = [...referenceImages];
    }
  }
  if (request.model === "nano-banana-2" && !hasReferences) {
    input.limit_generations = true;
  }

  return {
    endpoint,
    mode,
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
  const images = isRecord(value)
    ? (value.images ?? (value.image ? [value.image] : undefined))
    : undefined;
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("fal result must contain at least one image");
  }

  return images.map((image, index) => {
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

export function buildFalAngleInput(params: {
  imageData: string;
  horizontal: number;
  vertical: number;
  zoom: number;
  outputSize?: { width: number; height: number };
}) {
  const size = params.outputSize;
  if (
    !size ||
    !Number.isInteger(size.width) ||
    !Number.isInteger(size.height) ||
    size.width <= 0 ||
    size.height <= 0 ||
    size.width * size.height > 1_000_000
  )
    throw new Error("Invalid multi-angle output size");
  return {
    image_urls: [params.imageData],
    horizontal_angle: params.horizontal < 0 ? params.horizontal + 360 : params.horizontal,
    vertical_angle: params.vertical,
    zoom: params.zoom,
    image_size: size,
    output_format: "png" as const,
    enable_safety_checker: true,
    num_images: 1,
  };
}

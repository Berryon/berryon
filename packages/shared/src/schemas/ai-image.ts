import { z } from "zod";
import {
  IMAGE_MODEL_REGISTRY,
  isVideoDurationInRange,
  resolvePublicVideoMaxReferenceImages,
  VIDEO_MODEL_REGISTRY,
} from "../config/model-registry";
import { catalogVideoModelRate, resolveCatalogVideoModel } from "../config/video-model-catalog";
import {
  GIF_DEFAULT_FRAME_COUNT,
  GIF_FRAME_DURATION_STEP_MS,
  GIF_MAX_FRAME_COUNT,
  GIF_MAX_FRAME_DURATION_MS,
  GIF_MIN_FRAME_COUNT,
  GIF_MIN_FRAME_DURATION_MS,
  isValidGifFrameDuration,
  validateGifAnimationBudget,
  validateGifFrameDimensions,
} from "../lib/gif-output";
import { klingLongImageOptionsSchema, klingLongImageRequestIssue } from "../lib/kling-long-image";
import {
  MAGI_2_REFERENCE_AUDIO_TYPES,
  MAGI_2_REFERENCE_VIDEO_TYPES,
  magi2ReferenceMediaByteLimit,
} from "../lib/magi-2";
import {
  assertMuseVideo2Generation,
  isMuseVideo2Model,
  type MuseVideo2GenerationInput,
  MuseVideo2RequestError,
} from "../lib/muse-video-2";
import { NANO_BANANA_3_UPSCALE_RESOLUTIONS, nanoBanana3RequestIssue } from "../lib/nano-banana-3";
import { PixVerseError, resolvePixVerse } from "../lib/pixverse-v7";
import {
  aiModelSchema,
  type CatalogVideoModelId,
  type VideoModel,
  videoModelSchema,
} from "./generation-model";
import { mediaReferenceSchema } from "./media-reference";
import { isCatalogVideoModelId, storedVideoModelSchema } from "./video-model-catalog";

export {
  type AIModel,
  aiModelSchema,
  type BuiltInVideoModel,
  type CatalogVideoModelId,
  type VideoModel,
  videoModelSchema,
} from "./generation-model";

/**
 * Image source type
 * - "ai": AI-generated image
 * - "upload": User-uploaded image
 */
export const imageSourceSchema = z.enum(["ai", "upload"]);
export type ImageSource = z.infer<typeof imageSourceSchema>;

/**
 * Supported aspect ratios
 * Full list from image provider docs, including APIMart Nano Banana 2 extremes.
 */
export const aspectRatioSchema = z.enum([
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
  "1:4",
  "4:1",
  "1:8",
  "8:1",
]);

export type AspectRatio = z.infer<typeof aspectRatioSchema>;

/**
 * Supported image sizes (resolutions)
 * - 1K: 1024px - Social media, web display
 * - 0.5K: 512px - Quick drafts (lower cost)
 * - 2K: 2048px - High quality content
 * - 4K: 4096px - Professional design, printing (higher cost)
 */
export const imageSizeSchema = z.enum(["0.5K", "1K", "2K", "3K", "4K", "8K"]);

export type ImageSize = z.infer<typeof imageSizeSchema>;

/** Background transparency mode for models with supportsBackground (e.g. Nano Banana 3). */
export const imageBackgroundSchema = z.enum(["auto", "transparent", "opaque"]);

export type ImageBackground = z.infer<typeof imageBackgroundSchema>;

/**
 * Image generation quality tier.
 * Each tier maps to a different per-image price.
 */
export const imageQualitySchema = z.enum(["low", "medium", "high"]);

export type ImageQuality = z.infer<typeof imageQualitySchema>;

export const midjourneyOptionsSchema = z.object({
  hd: z.boolean().default(false),
  raw: z.boolean().default(false),
  referenceStrength: z.number().min(0).max(3).default(1),
});

export type MidjourneyOptions = z.infer<typeof midjourneyOptionsSchema>;

export const imageOutputFormatSchema = z.enum(["png", "gif"]);

export type ImageOutputFormat = z.infer<typeof imageOutputFormatSchema>;

const generateImageObjectSchema = z.object({
  projectId: z.guid(),
  prompt: z.string().min(1, "Prompt is required"),
  negativePrompt: z.string().optional(),
  aspectRatio: aspectRatioSchema.default("1:1"),
  imageSize: imageSizeSchema.default("1K"),
  model: aiModelSchema.default("nano-banana-2"),
  // Number of images to generate (1-4, default 1). Per-model limit enforced in route.
  numberOfImages: z.coerce.number().int().min(1).max(4).default(1),
  // Reference images for image-to-image generation (uploaded URLs, max 14 for pro)
  referenceImages: z
    .array(mediaReferenceSchema)
    .max(14, "Maximum 14 reference images allowed")
    .optional(),
  // Quality tier (only used by models with supportsQuality; ignored otherwise)
  quality: imageQualitySchema.optional(),
  // Custom pixel dimensions for supportsCustomDimensions models
  // (currently gpt-image-2/2.5/2.6). Omitted when aspectRatio is "auto"; otherwise
  // the route enforces both values and runs validateGptImage2Dimensions.
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  // Animated GIF output (GPT Image 2.6 only). Omitted/undefined means png.
  outputFormat: imageOutputFormatSchema.optional(),
  frameCount: z.coerce.number().int().min(GIF_MIN_FRAME_COUNT).max(GIF_MAX_FRAME_COUNT).optional(),
  frameDurationMs: z.coerce
    .number()
    .int()
    .min(GIF_MIN_FRAME_DURATION_MS)
    .max(GIF_MAX_FRAME_DURATION_MS)
    .refine(isValidGifFrameDuration, {
      message: `frameDurationMs must be a multiple of ${GIF_FRAME_DURATION_STEP_MS} between ${GIF_MIN_FRAME_DURATION_MS} and ${GIF_MAX_FRAME_DURATION_MS}`,
    })
    .optional(),
  midjourneyOptions: midjourneyOptionsSchema.optional(),
  moodboardId: z.guid().optional(),
  /** Kling Image 4.0 Long Image mode. Required for that model and rejected for others. */
  longImage: klingLongImageOptionsSchema.optional(),
  /** Background transparency mode (auto/transparent/opaque). Only for supportsBackground models. */
  background: imageBackgroundSchema.optional(),
  /** Request editable layered SVG output (Nano Banana 3 only). */
  editableSvg: z.boolean().optional(),
});

type GenerateImageObject = z.infer<typeof generateImageObjectSchema>;

function validateGifImageRequest(
  value: Omit<GenerateImageObject, "projectId">,
  ctx: z.RefinementCtx,
) {
  if (value.outputFormat !== "gif") return;
  if (value.editableSvg) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Editable SVG mode cannot be combined with animated GIF output",
      path: ["editableSvg"],
    });
  }
  const model = IMAGE_MODEL_REGISTRY[value.model];
  if (!model.supportsGif) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Model ${model.name} does not support animated GIF output`,
      path: ["outputFormat"],
    });
  }
  // fal's edit endpoint has no GIF support, so reference-image and moodboard
  // (edit) flows must stay still images.
  if (value.referenceImages?.length || value.moodboardId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Animated GIF is only supported for text-to-image generation",
      path: ["outputFormat"],
    });
  }
  if (value.numberOfImages > 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Animated GIF supports one animation per request",
      path: ["numberOfImages"],
    });
  }
  if (value.width && value.height) {
    const frameDimensionError = validateGifFrameDimensions(value.width, value.height);
    if (frameDimensionError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: frameDimensionError,
        path: ["width"],
      });
    }
  }
  if (value.width && value.height && value.aspectRatio !== "auto") {
    const budgetError = validateGifAnimationBudget({
      frameCount: value.frameCount ?? GIF_DEFAULT_FRAME_COUNT,
      height: value.height,
      width: value.width,
    });
    if (budgetError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: budgetError,
        path: ["frameCount"],
      });
    }
  }
}

export function singleImageRequestIssue(value: {
  model?: string;
  imageSize?: string;
  aspectRatio?: string;
  numberOfImages?: number;
  referenceImages?: readonly string[];
  quality?: string;
  background?: string;
  width?: number;
  height?: number;
}) {
  if (
    value.model !== "muse-image-2" &&
    value.model !== "flux-3.1-image" &&
    value.model !== "flux-3.1-image-fast"
  )
    return;
  const model = IMAGE_MODEL_REGISTRY[value.model];
  if ((value.numberOfImages ?? 1) !== 1) return "numberOfImages";
  if ((value.referenceImages?.length ?? 0) > (model.maxReferenceImages ?? 0))
    return "referenceImages";
  if (
    value.referenceImages?.some((url) =>
      /\.(?:pdf|mp4|webm|mov|m4v|avi|mkv|mp3|wav|aac|m4a|flac|ogg)$/i.test(
        url.split(/[?#]/, 1)[0] ?? "",
      ),
    )
  )
    return "referenceImages";
  if (!model.supportedSizes.some((size) => size === (value.imageSize ?? "1K"))) return "imageSize";
  if (!model.supportedAspectRatios.some((ratio) => ratio === (value.aspectRatio ?? "1:1")))
    return "aspectRatio";
  if (value.quality !== undefined) return "quality";
  if (value.background !== undefined) return "background";
  if (value.width !== undefined || value.height !== undefined) return "width";
}

function validateGenerateImageRequest(
  value: Omit<GenerateImageObject, "projectId">,
  ctx: z.RefinementCtx,
) {
  const field = singleImageRequestIssue(value);
  if (field)
    ctx.addIssue({
      code: "custom",
      path: [field],
      message: `Unsupported ${field} for ${value.model}`,
    });
  validateGifImageRequest(value, ctx);
  const model = IMAGE_MODEL_REGISTRY[value.model];
  if (value.background !== undefined && !model.supportsBackground) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Model ${model.name} does not support background transparency mode`,
      path: ["background"],
    });
  }
  const nanoBanana3Issue = nanoBanana3RequestIssue(value);
  if (nanoBanana3Issue) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: nanoBanana3Issue.message,
      path: nanoBanana3Issue.path,
    });
  }
  const longImageIssue = klingLongImageRequestIssue(value);
  if (!longImageIssue) return;
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    message: longImageIssue.message,
    path: longImageIssue.path,
  });
}

export const generateImageSchema = generateImageObjectSchema.superRefine(
  validateGenerateImageRequest,
);

export type GenerateImage = z.infer<typeof generateImageSchema>;

/** Persisted task payload variant: projectId is optional for projectless tasks. */
export const generateImageTaskSchema = generateImageObjectSchema
  .extend({ projectId: z.guid().optional() })
  .superRefine(validateGenerateImageRequest);

export type GenerateImageTask = z.infer<typeof generateImageTaskSchema>;

export const generationHistorySchema = z.object({
  projectId: z.guid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type GenerationHistory = z.infer<typeof generationHistorySchema>;

/**
 * Schema for inpainting an image
 * Inpainting replaces a masked region of an image with AI-generated content
 */
export const inpaintImageSchema = z.object({
  projectId: z.guid(),
  prompt: z.string().min(1, "Prompt is required"),
  // Original uploaded image URL
  imageData: mediaReferenceSchema,
  // Uploaded mask URL - white pixels indicate areas to regenerate
  maskData: mediaReferenceSchema,
  // Optional extra reference images (max 13 so base + references <= 14)
  referenceImages: z.array(mediaReferenceSchema).max(13).optional(),
});

export type InpaintImage = z.infer<typeof inpaintImageSchema>;

export const videoAspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
]);

export type VideoAspectRatio = z.infer<typeof videoAspectRatioSchema>;

export const videoResolutionSchema = z.enum(["480p", "720p", "768p", "1080p", "2k", "4k"]);

export type VideoResolution = z.infer<typeof videoResolutionSchema>;

export const DEFAULT_HAPPY_HORSE_VIDEO_RESOLUTION: VideoResolution = "720p";

export const videoInputModeSchema = z.enum(["first-frame", "start-end", "reference"]);

export type VideoInputMode = z.infer<typeof videoInputModeSchema>;

function normalizeLegacyVideoReferenceImage(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }

  const input = value as Record<string, unknown>;
  if (typeof input.referenceImage !== "string" || Array.isArray(input.referenceImages)) {
    return value;
  }

  const { referenceImage: _referenceImage, ...rest } = input;
  return {
    ...rest,
    referenceImages: [_referenceImage],
  };
}

/**
 * Server-issued private-avatar asset reference, e.g. `asset://asset-...`.
 * Only the server may write it; it is never accepted from public video schemas.
 */
export const privateAvatarAssetReferenceSchema = z
  .string()
  .regex(/^asset:\/\/asset-[A-Za-z0-9_-]+$/, "Invalid private-avatar asset reference");

const requestVideoModelSchema = z.union([
  videoModelSchema,
  z.custom<CatalogVideoModelId>(
    (value) => typeof value === "string" && isCatalogVideoModelId(value),
    { message: "Unknown or unavailable catalog video model" },
  ),
]);

const generateVideoObjectSchema = z.object({
  projectId: z.guid(),
  prompt: z.string().min(1, "Prompt is required"),
  aspectRatio: videoAspectRatioSchema.default("16:9"),
  model: requestVideoModelSchema.default("veo-3.1-fast-generate-preview"),
  duration: z.coerce.number().int().min(1).max(45).default(5),
  // Reference images for image-to-video generation (uploaded URLs)
  referenceImages: z
    .array(mediaReferenceSchema)
    .max(50, "Maximum 50 reference images allowed")
    .optional(),
  referenceVideos: z.array(mediaReferenceSchema).max(10).optional(),
  referenceAudios: z.array(mediaReferenceSchema).max(10).optional(),
  referenceVideoSeconds: z.array(z.number()).max(10).optional(),
  referenceAudioSeconds: z.array(z.number()).max(10).optional(),
  videoInputMode: videoInputModeSchema.optional(),
  generateAudio: z.boolean().optional(),
  startImage: mediaReferenceSchema.optional(),
  endImage: mediaReferenceSchema.optional(),
  resolution: videoResolutionSchema.optional(),
  /**
   * VI05: audio switch for models that expose a provider audio field (see
   * `VideoModelConfig.supportsAudio`). Omitted keeps the provider default (audio on).
   */
  audio: z.boolean().optional(),
  moodboardId: z.guid().optional(),
});

function validateMuseVideo2(value: MuseVideo2GenerationInput, ctx: z.RefinementCtx) {
  if (!isMuseVideo2Model(value.model)) return;
  try {
    assertMuseVideo2Generation(value);
  } catch (error) {
    if (!(error instanceof MuseVideo2RequestError)) throw error;
    ctx.addIssue({ code: "custom", path: [error.field], message: error.message });
  }
}

function validatePixVerse(value: VideoGenerationValidationInput, ctx: z.RefinementCtx) {
  try {
    resolvePixVerse(value);
  } catch (error) {
    if (!(error instanceof PixVerseError)) throw error;
    ctx.addIssue({ code: "custom", path: [error.field], message: error.message });
  }
}
type VideoGenerationValidationInput = {
  prompt: string;
  model: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  referenceImages?: readonly string[];
  referenceVideos?: readonly string[];
  referenceAudios?: readonly string[];
  referenceVideoSeconds?: readonly number[];
  referenceAudioSeconds?: readonly number[];
  videoInputMode?: "first-frame" | "start-end" | "reference";
  startImage?: string;
  endImage?: string;
  referenceAssets?: readonly string[];
};

function validateCatalogVideoGeneration(
  value: VideoGenerationValidationInput,
  ctx: z.RefinementCtx,
) {
  const resolved = resolveCatalogVideoModel(value.model);
  if (!resolved?.available) {
    ctx.addIssue({
      code: "custom",
      path: ["model"],
      message: "Unknown or unavailable catalog video model",
    });
    return;
  }
  const model = resolved.model;
  if (!model.durations.includes(value.duration)) {
    ctx.addIssue({
      code: "custom",
      path: ["duration"],
      message: "Unsupported duration for this video model",
    });
  }
  if (!(model.aspectRatios as readonly VideoAspectRatio[]).includes(value.aspectRatio)) {
    ctx.addIssue({
      code: "custom",
      path: ["aspectRatio"],
      message: "Unsupported aspect ratio for this video model",
    });
  }
  if (
    value.resolution !== undefined &&
    catalogVideoModelRate(model, value.resolution) === undefined
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["resolution"],
      message: "Unsupported resolution for this video model",
    });
  }
  const mediaFields = [
    "referenceImages",
    "referenceVideos",
    "referenceAudios",
    "referenceVideoSeconds",
    "referenceAudioSeconds",
    "referenceAssets",
  ] as const;
  for (const field of mediaFields) {
    if ((value[field]?.length ?? 0) > 0) {
      ctx.addIssue({
        code: "custom",
        path: [field],
        message: "This model accepts text-to-video only and does not accept attached media",
      });
    }
  }
  if (value.startImage !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["startImage"],
      message: "This model does not support start/end frames",
    });
  }
  if (value.endImage !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["endImage"],
      message: "This model does not support start/end frames",
    });
  }
  if (value.videoInputMode !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["videoInputMode"],
      message: "This model accepts text-to-video only",
    });
  }
}

function validateGenerateVideoInput(value: VideoGenerationValidationInput, ctx: z.RefinementCtx) {
  if (isCatalogVideoModelId(value.model)) {
    validateCatalogVideoGeneration(value, ctx);
    return;
  }
  if (value.model === "pixverse-v7") return validatePixVerse(value, ctx);
  validateMuseVideo2(value, ctx);
  if (!isVideoDurationInRange(value.model, value.duration)) {
    ctx.addIssue({
      code: "custom",
      path: ["duration"],
      message: "Unsupported duration for this video model",
    });
  }
}

function defaultCatalogAspectRatio(aspectRatios: readonly VideoAspectRatio[]): VideoAspectRatio {
  return aspectRatios.includes("16:9") ? "16:9" : aspectRatios[0]!;
}

function normalizeVideoRequestInput(value: unknown): unknown {
  const normalized = normalizeLegacyVideoReferenceImage(value);
  if (typeof normalized !== "object" || normalized === null || Array.isArray(normalized)) {
    return normalized;
  }
  const input = normalized as Record<string, unknown>;
  if (
    typeof input.model !== "string" ||
    !isCatalogVideoModelId(input.model) ||
    (input.duration !== undefined && input.aspectRatio !== undefined)
  ) {
    return normalized;
  }
  const catalog = resolveCatalogVideoModel(input.model)?.model;
  if (!catalog) return normalized;
  let next = input;
  if (input.duration === undefined) {
    next = { ...next, duration: catalog.defaultDuration };
  }
  if (input.aspectRatio === undefined) {
    next = { ...next, aspectRatio: defaultCatalogAspectRatio(catalog.aspectRatios) };
  }
  return next;
}

function rejectCatalogReferenceAssets(value: unknown, ctx: z.RefinementCtx) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const input = value as Record<string, unknown>;
  if (typeof input.model !== "string" || !isCatalogVideoModelId(input.model)) return;
  const referenceAssets = input.referenceAssets;
  if (
    referenceAssets !== undefined &&
    (!Array.isArray(referenceAssets) || referenceAssets.length > 0)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["referenceAssets"],
      message: "This model accepts text-to-video only and does not accept attached media",
    });
  }
}

export const generateVideoSchema = z.preprocess(
  normalizeVideoRequestInput,
  z
    .unknown()
    .superRefine(rejectCatalogReferenceAssets)
    .pipe(generateVideoObjectSchema.superRefine(validateGenerateVideoInput)),
);

export type GenerateVideo = z.infer<typeof generateVideoSchema>;

const generateVideoTaskObjectSchema = generateVideoObjectSchema.extend({
  projectId: z.guid().optional(),
  referenceAssets: z.array(privateAvatarAssetReferenceSchema).max(9).optional(),
});

export const generateVideoTaskSchema = z.preprocess(
  normalizeVideoRequestInput,
  generateVideoTaskObjectSchema.superRefine(validateGenerateVideoInput),
);
export type GenerateVideoTaskRequest = z.infer<typeof generateVideoTaskSchema>;

const storedGenerateVideoObjectSchema = generateVideoObjectSchema.extend({
  model: storedVideoModelSchema.default("veo-3.1-fast-generate-preview"),
});

function validateStoredVideoInput(value: VideoGenerationValidationInput, ctx: z.RefinementCtx) {
  if (isCatalogVideoModelId(value.model)) return;
  validateMuseVideo2(value, ctx);
  if (!isVideoDurationInRange(value.model, value.duration)) {
    ctx.addIssue({
      code: "custom",
      path: ["duration"],
      message: "Unsupported duration for this video model",
    });
  }
}

export const storedGenerateVideoSchema = z.preprocess(
  normalizeVideoRequestInput,
  storedGenerateVideoObjectSchema.superRefine(validateStoredVideoInput),
);
export type StoredGenerateVideo = z.infer<typeof storedGenerateVideoSchema>;

export const storedGenerateVideoTaskSchema = z.preprocess(
  normalizeVideoRequestInput,
  storedGenerateVideoObjectSchema
    .extend({
      projectId: z.guid().optional(),
      referenceAssets: z.array(privateAvatarAssetReferenceSchema).max(9).optional(),
    })
    .superRefine(validateStoredVideoInput),
);
export type StoredGenerateVideoTaskRequest = z.infer<typeof storedGenerateVideoTaskSchema>;

const marketingToolSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "toolSlug must be a kebab-case slug");

/**
 * Client body for POST /marketing-tools/video/private-avatar. The route reviews the uploaded
 * photos with APIMart private-likeness review before minting the generation task.
 */
export const marketingPrivateAvatarVideoGenerateSchema = z
  .object({
    prompt: z.string().trim().min(1).max(6000),
    model: z.literal("seedance-2.0"),
    duration: z.coerce.number().int().min(1).max(30),
    resolution: videoResolutionSchema.optional(),
    aspectRatio: videoAspectRatioSchema,
    generateAudio: z.boolean().optional(),
    referenceImages: z.array(mediaReferenceSchema).min(1).max(2),
    consent: z.literal(true),
    /** Kebab-case slug of the trend page that owns the request; stored for task attribution. */
    toolSlug: marketingToolSlugSchema,
  })
  .strict()
  .refine((value) => isVideoDurationInRange(value.model, value.duration), {
    message: "Unsupported duration for this video model",
    path: ["duration"],
  });

export type MarketingPrivateAvatarVideoGenerate = z.infer<
  typeof marketingPrivateAvatarVideoGenerateSchema
>;

export const marketingVideoGenerateSchema = z
  .object({
    prompt: z.string().trim().min(1).max(20_000),
    model: videoModelSchema,
    duration: z.coerce.number().int().min(1).max(45),
    resolution: videoResolutionSchema.optional(),
    aspectRatio: videoAspectRatioSchema,
    referenceImages: z.array(mediaReferenceSchema).max(50).optional(),
    referenceVideos: z.array(mediaReferenceSchema).max(10).optional(),
    referenceAudios: z.array(mediaReferenceSchema).max(10).optional(),
    referenceVideoSeconds: z.array(z.number()).max(10).optional(),
    referenceAudioSeconds: z.array(z.number()).max(10).optional(),
    startImage: mediaReferenceSchema.optional(),
    endImage: mediaReferenceSchema.optional(),
    videoInputMode: videoInputModeSchema.optional(),
    generateAudio: z.boolean().optional(),
    /** Kebab-case slug of the public page that owns the request; stored for task attribution. */
    toolSlug: marketingToolSlugSchema.optional(),
  })
  .strict()
  .overwrite((value) =>
    value.model === "pixverse-v7" && value.referenceImages?.length && !value.videoInputMode
      ? { ...value, videoInputMode: "reference" as const }
      : value,
  )
  .superRefine((value, ctx) => {
    if (value.model === "pixverse-v7") return validatePixVerse(value, ctx);
    if (isMuseVideo2Model(value.model)) return validateMuseVideo2(value, ctx);
    if (!isVideoDurationInRange(value.model, value.duration)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Unsupported duration for this video model",
        path: ["duration"],
      });
    }
    const config = VIDEO_MODEL_REGISTRY[value.model];
    const maxPromptLength = config.promptMaxLength ?? 6000;
    if (value.prompt.length > maxPromptLength) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Prompt is too long",
        path: ["prompt"],
      });
    }
    const maxRefImages = resolvePublicVideoMaxReferenceImages(config);
    if ((value.referenceImages?.length ?? 0) > maxRefImages) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Maximum ${maxRefImages} reference images allowed`,
        path: ["referenceImages"],
      });
    }
    if ((value.startImage || value.endImage) && !config.supportsStartEndFrames) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "This model does not support start/end frames",
        path: ["startImage"],
      });
    }
    const maxRefVideos = config.maxReferenceVideos ?? 0;
    if ((value.referenceVideos?.length ?? 0) > maxRefVideos) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          maxRefVideos > 0
            ? `Maximum ${maxRefVideos} reference videos allowed`
            : "This model does not accept reference videos",
        path: ["referenceVideos"],
      });
    }
    const maxRefAudios = config.maxReferenceAudios ?? 0;
    if ((value.referenceAudios?.length ?? 0) > maxRefAudios) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          maxRefAudios > 0
            ? `Maximum ${maxRefAudios} reference audio clips allowed`
            : "This model does not accept reference audio",
        path: ["referenceAudios"],
      });
    }
  });

export const angleImageSchema = z.object({
  projectId: z.guid(),
  imageData: mediaReferenceSchema,
  horizontal: z.number().min(-180).max(180),
  vertical: z.number().min(-30).max(90),
  zoom: z.number().min(0).max(10),
});
export type AngleImage = z.infer<typeof angleImageSchema>;

export const angleImageTaskPayloadSchema = angleImageSchema.extend({
  outputSize: z
    .object({ width: z.number().int().positive(), height: z.number().int().positive() })
    .refine(({ width, height }) => width * height <= 1_000_000)
    .optional(),
});
export type AngleImageTaskPayload = z.infer<typeof angleImageTaskPayloadSchema>;

export function angleOutputSize({ width, height }: { width: number; height: number }) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0)
    return null;
  const ratio = Math.max(width, height) / Math.min(width, height);
  const long = Math.floor(Math.min(2048, Math.sqrt(1_000_000 * ratio)) / 16) * 16;
  const short = Math.min(Math.round(long / ratio / 16), Math.floor(1_000_000 / long / 16)) * 16;
  if (short < 16) return null;
  return width >= height ? { width: long, height: short } : { width: short, height: long };
}

const EXPAND_MIN_DIMENSION = 64;
const EXPAND_MAX_DIMENSION = 8192;
const EXPAND_MAX_PIXELS = 17_000_000;

const expandImagePayloadBaseSchema = z.object({
  imageData: mediaReferenceSchema,
  prompt: z.string().trim().max(2000).optional(),
  sourceWidth: z.number().int().positive(),
  sourceHeight: z.number().int().positive(),
  targetWidth: z.number().int().min(EXPAND_MIN_DIMENSION).max(EXPAND_MAX_DIMENSION),
  targetHeight: z.number().int().min(EXPAND_MIN_DIMENSION).max(EXPAND_MAX_DIMENSION),
  offsetX: z.number().int().min(0),
  offsetY: z.number().int().min(0),
});

const validateExpandImageGeometry = (
  value: z.infer<typeof expandImagePayloadBaseSchema>,
  ctx: z.RefinementCtx,
) => {
  if (value.offsetX + value.sourceWidth > value.targetWidth) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["offsetX"],
      message: "Source image must fit inside target width",
    });
  }
  if (value.offsetY + value.sourceHeight > value.targetHeight) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["offsetY"],
      message: "Source image must fit inside target height",
    });
  }
  if (value.targetWidth * value.targetHeight > EXPAND_MAX_PIXELS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetWidth"],
      message: "Expanded image exceeds the maximum output size",
    });
  }
  if (
    value.targetWidth === value.sourceWidth &&
    value.targetHeight === value.sourceHeight &&
    value.offsetX === 0 &&
    value.offsetY === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetWidth"],
      message: "Target canvas must be larger than the source image",
    });
  }
};

export const expandImagePayloadSchema = expandImagePayloadBaseSchema.superRefine(
  validateExpandImageGeometry,
);

export const expandImageSchema = expandImagePayloadBaseSchema
  .extend({
    projectId: z.guid(),
  })
  .superRefine(validateExpandImageGeometry);

export type ExpandImage = z.infer<typeof expandImageSchema>;

export const expandImageTaskPayloadSchema = expandImagePayloadBaseSchema
  .extend({
    projectId: z.guid().optional(),
  })
  .superRefine(validateExpandImageGeometry);

export type ExpandImageTaskPayload = z.infer<typeof expandImageTaskPayloadSchema>;

/**
 * Maximum file size for image upload (20MB)
 */
export const MAX_UPLOAD_SIZE = 20 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/**
 * Schema for uploading an image (legacy - used for form data)
 */
export const uploadImageSchema = z.object({
  projectId: z.guid(),
});

export type UploadImage = z.infer<typeof uploadImageSchema>;

/**
 * Schema for requesting a presigned upload URL
 * Client will use this URL to upload directly to R2
 */
export const presignUploadSchema = z.object({
  purpose: z.enum(["canvas", "mask"]).default("canvas"),
  projectId: z.guid(),
  filename: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export type PresignUpload = z.infer<typeof presignUploadSchema>;

/**
 * Schema for confirming upload completion
 * Called after client successfully uploads to R2
 */
export const confirmUploadSchema = z.object({
  purpose: z.enum(["canvas", "mask"]).default("canvas"),
  projectId: z.guid(),
  key: z.string().min(1),
  filename: z.string().min(1).max(255),
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_SIZE),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export type ConfirmUpload = z.infer<typeof confirmUploadSchema>;

export interface PresignUploadResponse {
  uploadUrl: string;
  relayUrl?: string;
  cdnUrl: string;
  key: string;
  expiresIn: number;
}

export interface ConfirmUploadResponse {
  id: string;
  r2Url: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  originalFileName: string;
}

/**
 * Supported upscale factors
 * - x2: Double the resolution (default)
 * - x4: Quadruple the resolution
 */
export const upscaleFactorSchema = z.enum(["x2", "x4"]);

export type UpscaleFactor = z.infer<typeof upscaleFactorSchema>;

export const upscaleEngineSchema = z.enum(["seedvr", "nano-banana-3"]);

export type UpscaleEngine = z.infer<typeof upscaleEngineSchema>;

export const nanoBanana3UpscaleResolutionSchema = z.enum(NANO_BANANA_3_UPSCALE_RESOLUTIONS);

/**
 * Schema for upscaling an image.
 * Supports fal SeedVR (default when `engine` is omitted or "seedvr") and
 * APIMart Nano Banana 3 (`engine: "nano-banana-3"` with `targetResolution`).
 */
const upscaleImagePayloadBaseSchema = z.object({
  // Original uploaded image URL
  imageData: mediaReferenceSchema,
  // Upscale factor (default x2, used by SeedVR)
  upscaleFactor: upscaleFactorSchema.default("x2"),
  // Upscale engine (omitted means "seedvr")
  engine: upscaleEngineSchema.optional(),
  // Target resolution tier for Nano Banana 3 upscale ("2K" | "4K" | "8K"; defaults to "4K" at execution)
  targetResolution: nanoBanana3UpscaleResolutionSchema.optional(),
});

function validateUpscaleImagePayload(
  value: z.infer<typeof upscaleImagePayloadBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (value.targetResolution !== undefined && (value.engine ?? "seedvr") !== "nano-banana-3") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetResolution"],
      message: "targetResolution is only supported when engine is nano-banana-3",
    });
  }
}

export const upscaleImagePayloadSchema = upscaleImagePayloadBaseSchema.superRefine(
  validateUpscaleImagePayload,
);

export const upscaleImageSchema = upscaleImagePayloadBaseSchema
  .extend({
    projectId: z.guid(),
  })
  .superRefine(validateUpscaleImagePayload);

export type UpscaleImage = z.infer<typeof upscaleImageSchema>;

export const upscaleImageTaskPayloadSchema = upscaleImagePayloadBaseSchema
  .extend({
    projectId: z.guid().optional(),
  })
  .superRefine(validateUpscaleImagePayload);

export type UpscaleImageTaskPayload = z.infer<typeof upscaleImageTaskPayloadSchema>;

/**
 * Schema for removing background from an image.
 * Uses fal.ai Bria RMBG 2.0 to produce a transparent-background PNG.
 */
const removeBackgroundPayloadSchema = z.object({
  // Uploaded source image URL.
  imageData: mediaReferenceSchema,
});

export const removeBackgroundSchema = removeBackgroundPayloadSchema.extend({
  projectId: z.guid(),
});

export type RemoveBackgroundImage = z.infer<typeof removeBackgroundSchema>;

export const removeBackgroundTaskPayloadSchema = removeBackgroundPayloadSchema.extend({
  projectId: z.guid().optional(),
});

export type RemoveBackgroundTaskPayload = z.infer<typeof removeBackgroundTaskPayloadSchema>;

/**
 * Schema for vectorizing a raster image into a native SVG.
 * Uses fal-ai/recraft/vectorize.
 */
const vectorizeImagePayloadSchema = z.object({
  imageData: mediaReferenceSchema,
});

export const vectorizeImageSchema = vectorizeImagePayloadSchema.extend({
  projectId: z.guid(),
});

export type VectorizeImage = z.infer<typeof vectorizeImageSchema>;

export const vectorizeImageTaskPayloadSchema = vectorizeImagePayloadSchema.extend({
  projectId: z.guid().optional(),
});

export type VectorizeImageTaskPayload = z.infer<typeof vectorizeImageTaskPayloadSchema>;

// Task inputs use the same upload protocol without creating a gallery image.
export const marketingToolUploadSchema = presignUploadSchema.omit({
  projectId: true,
  width: true,
  height: true,
  purpose: true,
});
export const marketingToolUploadConfirmSchema = marketingToolUploadSchema.extend({
  key: z.string().min(1).max(512),
});

export const marketingReferenceMediaUploadSchema = z
  .object({
    filename: z.string().min(1).max(255),
    contentType: z.enum([...MAGI_2_REFERENCE_VIDEO_TYPES, ...MAGI_2_REFERENCE_AUDIO_TYPES]),
    fileSize: z.number().int().positive(),
  })
  .superRefine((value, ctx) => {
    const limit = magi2ReferenceMediaByteLimit(value.contentType);
    if (limit !== undefined && value.fileSize > limit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Reference media exceeds the upload limit",
        path: ["fileSize"],
      });
    }
  });

export const marketingReferenceMediaUploadConfirmSchema =
  marketingReferenceMediaUploadSchema.extend({
    key: z.string().min(1).max(512),
  });

export const imageToPromptRequestSchema = z.object({
  imageUrl: z.string().url("Image must be uploaded before analysis"),
});

export const imageToPromptAnalysisSchema = z.object({
  observed: z.object({
    subject: z.string().trim().min(1),
    environment: z.string().trim().min(1),
    composition: z.string().trim().min(1),
    lighting: z.string().trim().min(1),
    palette: z.string().trim().min(1),
  }),
  inferred: z.object({
    mood: z.string().trim().min(1),
    style: z.string().trim().min(1),
    technical: z.string().trim().min(1),
  }),
  prompt: z.string().trim().min(1),
});

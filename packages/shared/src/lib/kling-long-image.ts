import { z } from "zod";
import type { PricingProfile } from "../config/pricing-profiles";

/** Berryon model id and APIMart call ID. The marketing slug is not a request id. */
export const KLING_V4_LONG_IMAGE_MODEL_ID = "kling-v4-long-image";

/**
 * Customer wait for one tall image. A documented long+2K sample took 432s, and
 * `estimated_time` always returns 60s, so it is not a timeout.
 */
export const KLING_V4_LONG_IMAGE_DELIVERY_MS = 20 * 60 * 1000;

export const KLING_LONG_IMAGE_MIN_EDGE = 300;
export const KLING_LONG_IMAGE_MAX_BYTES = 30 * 1024 * 1024;
export const KLING_LONG_IMAGE_MIN_RATIO = 2 / 5;
export const KLING_LONG_IMAGE_MAX_RATIO = 5 / 2;
export const KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT = 166_000;
export const KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT = 71_000;

/** APIMart Gold list price for every product, style, or subject reference. */
export const KLING_LONG_IMAGE_REFERENCE_USD = 0.0029;

/**
 * Output tiers. Request `resolution` stays `1K` or `2K`; these keys are billing
 * tiers (`kling-v4-long-image@1K-SHORT` and so on) plus `@input` for references.
 */
export const KLING_LONG_IMAGE_OUTPUT_USD = {
  ecommerce: {
    short: { "1K": 0.2143, "2K": 0.2571 },
    medium: { "1K": 0.4286, "2K": 0.5 },
    long: { "1K": 0.7143, "2K": 0.7857 },
  },
  webpage: { "1K": 0.5, "2K": 0.5429 },
} as const;

export const klingLongImageSkillSchema = z.enum(["ecommerce", "webpage"]);
export const klingLongImageLengthSchema = z.enum(["short", "medium", "long"]);
export const klingLongImageRoleSchema = z.enum(["style", "subject"]);

export const klingLongImageOptionsSchema = z.object({
  skill: klingLongImageSkillSchema,
  length: klingLongImageLengthSchema.optional(),
  webpageRoles: z.array(klingLongImageRoleSchema).max(2).optional(),
});

export type KlingLongImageSkill = z.infer<typeof klingLongImageSkillSchema>;
export type KlingLongImageLength = z.infer<typeof klingLongImageLengthSchema>;
export type KlingLongImageRole = z.infer<typeof klingLongImageRoleSchema>;
export type KlingLongImageOptions = z.infer<typeof klingLongImageOptionsSchema>;
export type KlingLongImageResolution = "1K" | "2K";

export interface KlingLongImageIssue {
  code: string;
  message: string;
  path: Array<string | number>;
}

export interface KlingLongImageProviderBody {
  model: typeof KLING_V4_LONG_IMAGE_MODEL_ID;
  prompt: string;
  skill: KlingLongImageSkill;
  resolution: KlingLongImageResolution;
  length?: KlingLongImageLength;
  image_urls?: string[];
  image_with_roles?: Array<{ url: string; role: KlingLongImageRole }>;
}

const FORBIDDEN_PROVIDER_FIELDS = [
  "n",
  "size",
  "aspect_ratio",
  "width",
  "height",
  "mask_url",
  "sequential_image_generation",
  "sequential_image_generation_options",
  "watermark",
  "quality",
] as const;

export interface KlingLongImageRequestFields {
  model?: string;
  prompt?: string;
  negativePrompt?: string;
  aspectRatio?: string;
  imageSize?: string;
  numberOfImages?: number;
  referenceImages?: string[];
  quality?: string;
  width?: number;
  height?: number;
  outputFormat?: string;
  frameCount?: number;
  frameDurationMs?: number;
  midjourneyOptions?: unknown;
  moodboardId?: string;
  longImage?: KlingLongImageOptions;
}

function issue(code: string, message: string, path: Array<string | number>): KlingLongImageIssue {
  return { code, message, path };
}

/** English-only, non-English-only, or mixed proportional character budget. */
export function klingLongImagePromptExceedsLimit(prompt: string): boolean {
  let english = 0;
  let other = 0;
  for (const char of prompt) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x7f) english += 1;
    else other += 1;
  }
  if (other === 0) return english > KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT;
  if (english === 0) return other > KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT;
  return (
    english / KLING_LONG_IMAGE_ENGLISH_PROMPT_LIMIT + other / KLING_LONG_IMAGE_OTHER_PROMPT_LIMIT >
    1
  );
}

export function klingLongImageReferenceIssue(input: {
  width?: number;
  height?: number;
  fileSize?: number;
  mimeType?: string;
}): KlingLongImageIssue | null {
  if (input.mimeType) {
    const mimeType = input.mimeType.toLowerCase();
    if (mimeType !== "image/jpeg" && mimeType !== "image/jpg" && mimeType !== "image/png") {
      return issue(
        "KLING_LONG_IMAGE_REF_TYPE",
        "Kling Image 4.0 Long Image references must be JPG or PNG.",
        ["referenceImages"],
      );
    }
  }
  if (input.fileSize !== undefined && input.fileSize > KLING_LONG_IMAGE_MAX_BYTES) {
    return issue(
      "KLING_LONG_IMAGE_REF_SIZE",
      "Each Kling Image 4.0 Long Image reference must be 30 MB or smaller.",
      ["referenceImages"],
    );
  }
  if (
    !input.width ||
    !input.height ||
    input.width < KLING_LONG_IMAGE_MIN_EDGE ||
    input.height < KLING_LONG_IMAGE_MIN_EDGE
  ) {
    return issue(
      "KLING_LONG_IMAGE_REF_DIMENSIONS",
      "Kling Image 4.0 Long Image references must be at least 300 px on both sides.",
      ["referenceImages"],
    );
  }
  const ratio = input.width / input.height;
  if (ratio < KLING_LONG_IMAGE_MIN_RATIO || ratio > KLING_LONG_IMAGE_MAX_RATIO) {
    return issue(
      "KLING_LONG_IMAGE_REF_RATIO",
      "Kling Image 4.0 Long Image references must have an aspect ratio between 2:5 and 5:2.",
      ["referenceImages"],
    );
  }
  return null;
}

export function klingWebpageRoles(
  referenceCount: number,
  singleRole: KlingLongImageRole = "style",
): KlingLongImageRole[] | undefined {
  if (referenceCount <= 0 || referenceCount > 2) return undefined;
  if (referenceCount === 1) return [singleRole];
  return ["style", "subject"];
}

export function klingLongImageRequestIssue(
  input: KlingLongImageRequestFields,
): KlingLongImageIssue | null {
  const isLongImage = input.model === KLING_V4_LONG_IMAGE_MODEL_ID;
  if (!isLongImage) {
    if (input.longImage) {
      return issue(
        "KLING_LONG_IMAGE_SKILL",
        "longImage options are only supported by Kling Image 4.0 Long Image.",
        ["longImage"],
      );
    }
    return null;
  }
  if (!input.prompt?.trim()) {
    return issue("KLING_LONG_IMAGE_PROMPT", "Prompt is required for Kling Image 4.0 Long Image.", [
      "prompt",
    ]);
  }
  if (klingLongImagePromptExceedsLimit(input.prompt)) {
    return issue(
      "KLING_LONG_IMAGE_PROMPT",
      "Prompt exceeds the Kling long-image limit: 166,000 English characters, 71,000 for other languages, mixed proportional.",
      ["prompt"],
    );
  }
  if (input.negativePrompt?.trim()) {
    return issue(
      "KLING_LONG_IMAGE_NEGATIVE",
      "Kling Image 4.0 Long Image does not support a negative prompt.",
      ["negativePrompt"],
    );
  }
  if (input.longImage?.skill !== "ecommerce" && input.longImage?.skill !== "webpage") {
    return issue(
      "KLING_LONG_IMAGE_SKILL",
      "Choose ecommerce or webpage for Kling Image 4.0 Long Image.",
      ["longImage", "skill"],
    );
  }
  if (input.imageSize !== "1K" && input.imageSize !== "2K") {
    return issue(
      "KLING_LONG_IMAGE_RESOLUTION",
      "Kling Image 4.0 Long Image only supports 1K or 2K.",
      ["imageSize"],
    );
  }
  if ((input.numberOfImages ?? 1) !== 1) {
    return issue(
      "KLING_LONG_IMAGE_COUNT",
      "Kling Image 4.0 Long Image returns one image per request.",
      ["numberOfImages"],
    );
  }
  if (input.aspectRatio && input.aspectRatio !== "1:1") {
    return issue(
      "KLING_LONG_IMAGE_ASPECT",
      "Kling Image 4.0 Long Image does not support aspect ratio. Height follows the content.",
      ["aspectRatio"],
    );
  }
  if (input.width !== undefined || input.height !== undefined) {
    return issue(
      "KLING_LONG_IMAGE_DIMENSIONS",
      "Kling Image 4.0 Long Image does not accept width, height, or aspect ratio.",
      ["width"],
    );
  }
  if (input.quality) {
    return issue(
      "KLING_LONG_IMAGE_QUALITY",
      "Kling Image 4.0 Long Image does not support a quality tier.",
      ["quality"],
    );
  }
  if (input.outputFormat || input.frameCount !== undefined || input.frameDurationMs !== undefined) {
    return issue(
      "KLING_LONG_IMAGE_FORMAT",
      "Kling Image 4.0 Long Image does not support GIF or a custom output format.",
      ["outputFormat"],
    );
  }
  if (input.midjourneyOptions) {
    return issue(
      "KLING_LONG_IMAGE_FORMAT",
      "Kling Image 4.0 Long Image does not support Midjourney options.",
      ["midjourneyOptions"],
    );
  }
  if (input.moodboardId) {
    return issue(
      "KLING_LONG_IMAGE_MOODBOARD",
      "Kling Image 4.0 Long Image does not use moodboards. Attach product, style, or subject images directly.",
      ["moodboardId"],
    );
  }

  const refs = input.referenceImages ?? [];
  if (input.longImage.skill === "ecommerce") {
    if (!input.longImage.length) {
      return issue(
        "KLING_LONG_IMAGE_LENGTH",
        "Choose short, medium, or long for an ecommerce long image.",
        ["longImage", "length"],
      );
    }
    if (input.longImage.webpageRoles?.length) {
      return issue(
        "KLING_LONG_IMAGE_WEBPAGE_ROLES",
        "Ecommerce product images do not use style or subject roles.",
        ["longImage", "webpageRoles"],
      );
    }
    if (refs.length < 1 || refs.length > 3) {
      return issue(
        "KLING_LONG_IMAGE_ECOMMERCE_REFS",
        "Ecommerce long images require 1 to 3 product reference images.",
        ["referenceImages"],
      );
    }
    return null;
  }

  if (input.longImage.length) {
    return issue("KLING_LONG_IMAGE_WEBPAGE_LENGTH", "Webpage mode does not support length.", [
      "longImage",
      "length",
    ]);
  }
  if (refs.length > 2) {
    return issue(
      "KLING_LONG_IMAGE_WEBPAGE_REFS",
      "Webpage mode accepts at most one style image and one subject image.",
      ["referenceImages"],
    );
  }
  const roles = input.longImage.webpageRoles ?? [];
  if (refs.length === 0) {
    if (roles.length > 0) {
      return issue("KLING_LONG_IMAGE_WEBPAGE_ROLES", "Webpage reference roles require images.", [
        "longImage",
        "webpageRoles",
      ]);
    }
    return null;
  }
  if (
    roles.length !== refs.length ||
    new Set(roles).size !== roles.length ||
    roles.some((role) => role !== "style" && role !== "subject")
  ) {
    return issue(
      "KLING_LONG_IMAGE_WEBPAGE_ROLES",
      "Webpage mode allows at most one style image and one subject image.",
      ["longImage", "webpageRoles"],
    );
  }
  return null;
}

export function buildKlingLongImageProviderBody(input: {
  prompt: string;
  imageSize?: string;
  numberOfImages?: number;
  aspectRatio?: string;
  referenceImages?: string[];
  longImage?: KlingLongImageOptions;
  negativePrompt?: string;
  width?: number;
  height?: number;
  quality?: string;
  outputFormat?: string;
  moodboardId?: string;
}): KlingLongImageProviderBody {
  const request = {
    model: KLING_V4_LONG_IMAGE_MODEL_ID,
    prompt: input.prompt,
    imageSize: input.imageSize,
    numberOfImages: input.numberOfImages,
    aspectRatio: input.aspectRatio,
    referenceImages: input.referenceImages,
    longImage: input.longImage,
    negativePrompt: input.negativePrompt,
    width: input.width,
    height: input.height,
    quality: input.quality,
    outputFormat: input.outputFormat,
    moodboardId: input.moodboardId,
  };
  const problem = klingLongImageRequestIssue(request);
  if (problem) throw new Error(problem.message);
  const longImage = input.longImage;
  if (!longImage) throw new Error("Choose ecommerce or webpage for Kling Image 4.0 Long Image.");
  const resolution: KlingLongImageResolution = input.imageSize === "2K" ? "2K" : "1K";
  const body: KlingLongImageProviderBody = {
    model: KLING_V4_LONG_IMAGE_MODEL_ID,
    prompt: input.prompt.trim(),
    skill: longImage.skill,
    resolution,
  };
  if (longImage.skill === "ecommerce") {
    body.length = longImage.length;
    body.image_urls = input.referenceImages;
    return body;
  }
  const refs = input.referenceImages ?? [];
  if (refs.length > 0) {
    body.image_with_roles = refs.map((url, index) => ({
      url,
      role: longImage.webpageRoles?.[index] ?? "style",
    }));
  }
  return body;
}

export function klingLongImageProviderBodyHasForbiddenField(
  body: KlingLongImageProviderBody,
): string | null {
  for (const field of FORBIDDEN_PROVIDER_FIELDS) {
    if (field in body) return field;
  }
  if (body.skill === "webpage" && ("length" in body || "image_urls" in body)) return "length";
  if (body.skill === "ecommerce" && "image_with_roles" in body) return "image_with_roles";
  return null;
}

export function klingLongImageSupplierUsd(input: {
  skill: KlingLongImageSkill;
  length?: KlingLongImageLength;
  imageSize?: string;
  referenceImageCount?: number;
  rates?: PricingProfile["longImageUsd"];
}): number {
  const size: KlingLongImageResolution = input.imageSize === "2K" ? "2K" : "1K";
  const rates = input.rates;
  const output =
    input.skill === "webpage"
      ? (rates?.webpage?.[size] ?? KLING_LONG_IMAGE_OUTPUT_USD.webpage[size])
      : (rates?.ecommerce?.[input.length ?? "medium"]?.[size] ??
        KLING_LONG_IMAGE_OUTPUT_USD.ecommerce[input.length ?? "medium"][size]);
  const referenceUsd = rates?.referenceUsd ?? KLING_LONG_IMAGE_REFERENCE_USD;
  return output + (input.referenceImageCount ?? 0) * referenceUsd;
}

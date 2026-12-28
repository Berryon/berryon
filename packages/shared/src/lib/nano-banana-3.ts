import type { AspectRatio, ImageBackground, ImageSize } from "../schemas/ai-image";

export const NANO_BANANA_3_MODEL_ID = "nano-banana-3" as const;
export const NANO_BANANA_3_PROVIDER_MODEL = "gemini-nano-banana-3" as const;
/** 8K transparent PNG runs take ~2 minutes on APIMart; keep a 10-minute delivery budget. */
export const NANO_BANANA_3_DELIVERY_MS = 10 * 60 * 1000;
export const NANO_BANANA_3_MAX_REFERENCE_IMAGES = 14;
export const NANO_BANANA_3_MAX_IMAGES = 4;
export const NANO_BANANA_3_DECOMPOSE_MAX_LAYERS = 7;
export const NANO_BANANA_3_INPAINT_MIN_PIXELS = 250_000;
export const NANO_BANANA_3_INPAINT_MAX_PIXELS = 4_194_304;
export const NANO_BANANA_3_INPAINT_1K_MAX_PIXELS = 1024 * 1024;
export const NANO_BANANA_3_UPSCALE_8K_MIN_PIXELS = 2_097_152;
export const NANO_BANANA_3_EDITABLE_SVG_MULTIPLIER = 3 as const;

export const NANO_BANANA_3_UPSCALE_RESOLUTIONS = ["2K", "4K", "8K"] as const;
export type NanoBanana3UpscaleResolution = (typeof NANO_BANANA_3_UPSCALE_RESOLUTIONS)[number];

export const DEFAULT_NANO_BANANA_3_DECOMPOSE_PROMPT =
  "Decompose this image into a clean reconstructed opaque background and separate pixel-aligned transparent foreground layers for each distinct subject and foreground element.";

export const NANO_BANANA_3_SUPPORTED_SIZES: readonly ImageSize[] = ["1K", "2K", "4K", "8K"];

export const NANO_BANANA_3_ASPECT_RATIOS: readonly AspectRatio[] = [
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
];

/**
 * https://api.apimart.ai/api/pricing/model?model=gemini-nano-banana-3 (2026-12-27, precharge_prices)
 * https://apimart.ai/model/nano-banana-3 default reference (1120 tokens/image @ $1.50/1M = $0.00168, rounded to $0.0017).
 */
export const NANO_BANANA_3_LIST_USD = {
  "1K": 0.0336,
  "2K": 0.0504,
  "4K": 0.1134,
  "8K": 0.3402,
} as const;

export const NANO_BANANA_3_REFERENCE_LIST_USD = 0.0017;

export type NanoBanana3ValidationInput = {
  model: string;
  imageSize?: ImageSize;
  numberOfImages?: number;
  background?: ImageBackground;
  editableSvg?: boolean;
};

export function nanoBanana3MaxImagesForSize(imageSize: ImageSize | undefined): number {
  return imageSize === "8K" ? 1 : NANO_BANANA_3_MAX_IMAGES;
}

export function nanoBanana3RequestIssue(
  value: NanoBanana3ValidationInput,
): { path: ["numberOfImages" | "background" | "editableSvg"]; message: string } | null {
  if (value.editableSvg && value.model !== NANO_BANANA_3_MODEL_ID) {
    return {
      path: ["editableSvg"],
      message: "Editable SVG artwork mode is only supported by Nano Banana 3",
    };
  }
  if (value.model !== NANO_BANANA_3_MODEL_ID) return null;
  if (value.imageSize === "8K" && (value.numberOfImages ?? 1) > 1) {
    return {
      path: ["numberOfImages"],
      message: "Nano Banana 3 8K supports one image per request",
    };
  }
  if (value.editableSvg) {
    if ((value.numberOfImages ?? 1) > 1) {
      return {
        path: ["numberOfImages"],
        message: "Nano Banana 3 editable SVG mode supports one artwork per request",
      };
    }
    if (value.background && value.background !== "auto") {
      return {
        path: ["background"],
        message: "Nano Banana 3 editable SVG mode manages layer transparency automatically",
      };
    }
  }
  return null;
}

const NANO_BANANA_3_MAX_ASPECT_RATIO = 8;

/**
 * Returns true when `width` and `height` are finite positive dimensions within
 * Nano Banana 3 masked editing's supported aspect ratio bounds (1:8 .. 8:1).
 */
export function isValidNanoBanana3MaskAspectRatio(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return false;
  }
  const ratio = width / height;
  return ratio >= 1 / NANO_BANANA_3_MAX_ASPECT_RATIO && ratio <= NANO_BANANA_3_MAX_ASPECT_RATIO;
}

/**
 * Proportionally clamps inpaint base dimensions into Nano Banana 3's valid
 * pixel budget ([250_000, 4_194_304]) while preserving the input aspect ratio
 * without distortion or stretching.
 */
export function clampNanoBanana3InpaintDimensions(
  width: number,
  height: number,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 1024, height: 1024 };
  }

  const pixels = width * height;
  let outW: number;
  let outH: number;

  if (pixels < NANO_BANANA_3_INPAINT_MIN_PIXELS) {
    const scale = Math.sqrt(NANO_BANANA_3_INPAINT_MIN_PIXELS / pixels);
    outW = Math.max(1, Math.round(width * scale));
    outH = Math.max(1, Math.round(height * scale));
    if (outW * outH < NANO_BANANA_3_INPAINT_MIN_PIXELS) {
      outW = Math.max(1, Math.ceil(width * scale));
      outH = Math.max(1, Math.ceil(height * scale));
    }
  } else if (pixels > NANO_BANANA_3_INPAINT_MAX_PIXELS) {
    const scale = Math.sqrt(NANO_BANANA_3_INPAINT_MAX_PIXELS / pixels);
    outW = Math.max(1, Math.round(width * scale));
    outH = Math.max(1, Math.round(height * scale));
    if (outW * outH > NANO_BANANA_3_INPAINT_MAX_PIXELS) {
      outW = Math.max(1, Math.floor(width * scale));
      outH = Math.max(1, Math.floor(height * scale));
    }
  } else {
    outW = Math.max(1, Math.round(width));
    outH = Math.max(1, Math.round(height));
  }

  if (isValidNanoBanana3MaskAspectRatio(width, height)) {
    if (outW > outH * NANO_BANANA_3_MAX_ASPECT_RATIO) {
      outW = outH * NANO_BANANA_3_MAX_ASPECT_RATIO;
      if (outW * outH < NANO_BANANA_3_INPAINT_MIN_PIXELS) {
        outH += 1;
        outW = outH * NANO_BANANA_3_MAX_ASPECT_RATIO;
      }
    } else if (outH > outW * NANO_BANANA_3_MAX_ASPECT_RATIO) {
      outH = outW * NANO_BANANA_3_MAX_ASPECT_RATIO;
      if (outW * outH < NANO_BANANA_3_INPAINT_MIN_PIXELS) {
        outW += 1;
        outH = outW * NANO_BANANA_3_MAX_ASPECT_RATIO;
      }
    }
  }

  return { width: outW, height: outH };
}

const NANO_BANANA_3_UPSCALE_SPECS: Record<
  NanoBanana3UpscaleResolution,
  { maxFactor: number; maxPixels: number; defaultSide: number }
> = {
  "2K": { maxFactor: 2, maxPixels: 2048 * 2048, defaultSide: 2048 },
  "4K": { maxFactor: 4, maxPixels: 4096 * 4096, defaultSide: 4096 },
  "8K": { maxFactor: 4, maxPixels: 8192 * 8192, defaultSide: 8192 },
};

/**
 * Estimates output pixel dimensions for Nano Banana 3 upscale:
 * max 2x per side for 2K, 4x for 4K/8K, capped to the tier pixel budget while preserving aspect ratio.
 */
export function estimateNanoBanana3UpscaleDimensions(
  width: number,
  height: number,
  tier: NanoBanana3UpscaleResolution,
): { width: number; height: number } {
  const spec = NANO_BANANA_3_UPSCALE_SPECS[tier];
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: spec.defaultSide, height: spec.defaultSide };
  }

  const inputPixels = width * height;
  const scale = Math.min(spec.maxFactor, Math.sqrt(spec.maxPixels / inputPixels));
  let outW = Math.max(1, Math.round(width * scale));
  let outH = Math.max(1, Math.round(height * scale));
  if (outW * outH > spec.maxPixels) {
    outW = Math.max(1, Math.floor(width * scale));
    outH = Math.max(1, Math.floor(height * scale));
  }
  return { width: outW, height: outH };
}

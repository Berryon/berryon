import type { AspectRatio, ImageBackground, ImageSize } from "../schemas/ai-image";

export const NANO_BANANA_3_MODEL_ID = "nano-banana-3" as const;
export const NANO_BANANA_3_PROVIDER_MODEL = "gemini-nano-banana-3" as const;
/** 8K transparent PNG runs take ~2 minutes on APIMart; keep a 10-minute delivery budget. */
export const NANO_BANANA_3_DELIVERY_MS = 10 * 60 * 1000;
export const NANO_BANANA_3_MAX_REFERENCE_IMAGES = 14;
export const NANO_BANANA_3_MAX_IMAGES = 4;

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
 * APIMart `gemini-nano-banana-3` published list prices (original_price per output tier)
 * and reference image input token rate (1120 tokens/image @ $1.50/1M = $0.00168, rounded to $0.0017).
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
};

export function nanoBanana3MaxImagesForSize(imageSize: ImageSize | undefined): number {
  return imageSize === "8K" ? 1 : NANO_BANANA_3_MAX_IMAGES;
}

export function nanoBanana3RequestIssue(
  value: NanoBanana3ValidationInput,
): { path: ["numberOfImages" | "background"]; message: string } | null {
  if (value.model !== NANO_BANANA_3_MODEL_ID) return null;
  if (value.imageSize === "8K" && (value.numberOfImages ?? 1) > 1) {
    return {
      path: ["numberOfImages"],
      message: "Nano Banana 3 8K supports one image per request",
    };
  }
  return null;
}

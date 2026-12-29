import { singleImageRequestIssue } from "@repo/shared";
/**
 * Berryon image model id → APIMart image model slug.
 *
 * User-facing prices live in shared pricing profiles, not here.
 * GPT uses APIMart's official routes here because the cheaper generic GPT routes do not expose
 * the same quality/custom-dimension surface we need to preserve.
 */
export interface ApimartModelConfig {
  model: string;
  fluxMode?: "quality" | "fast";
  supportsQuality?: boolean;
  /** Text-to-image GIF output through `output_format: "gif"`. */
  supportsGif?: boolean;
  /** Native RGBA background transparency mode (`auto` | `transparent` | `opaque`). */
  supportsBackground?: boolean;
  omitResolution?: boolean;
  lowerCaseResolution?: boolean;
  useCustomDimensions?: boolean;
  sendAutoSize?: boolean;
}

const APIMART_NANO_BANANA_3_MODEL = "gemini-nano-banana-3";
const APIMART_NANO_BANANA_2_MODEL = "gemini-3.1-flash-image-preview";
const APIMART_NANO_BANANA_PRO_MODEL = "gemini-3-pro-image-preview";

export const APIMART_IMAGE_MODEL_CONFIGS: Record<string, ApimartModelConfig> = {
  "nano-banana-3": {
    model: APIMART_NANO_BANANA_3_MODEL,
    supportsBackground: true,
    sendAutoSize: true,
  },
  "nano-banana-2": { model: APIMART_NANO_BANANA_2_MODEL },
  "nano-banana-2.1": { model: "gemini-nano-banana-2.1", sendAutoSize: true },
  "nano-banana-pro": { model: APIMART_NANO_BANANA_PRO_MODEL },
  "seedream-4.5": { model: "seedream-4.5" },
  "seedream-5-lite": { model: "doubao-seedream-5-0-lite" },
  "seedream-5-pro": { model: "doubao-seedream-5-0-pro" },
  "seedream-5.5": { model: "seedream-5-5" },
  "kling-v4-image": { model: "kling-v4-image", sendAutoSize: true },
  "flux-2-pro": { model: "flux-2-pro" },
  "flux-3-image": { model: "flux-3-image", lowerCaseResolution: true, sendAutoSize: true },
  "muse-image-2": { model: "muse-image-2-ext" },
  "flux-3.1-image": { model: "flux-3.1-image", fluxMode: "quality" },
  "flux-3.1-image-fast": { model: "flux-3.1-image", fluxMode: "fast" },
  "flux-3-image-klein": { model: "flux-3-image-klein", lowerCaseResolution: true },
  "gpt-image-1.5": {
    model: "gpt-image-1.5-official",
    supportsQuality: true,
    omitResolution: true,
  },
  "gpt-image-2.5-flare": {
    model: "gpt-image-2.5-flare",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.5-sunburst": {
    model: "gpt-image-2.5-sunburst",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.6-flare": {
    model: "gpt-image-2.6-flare",
    supportsQuality: true,
    supportsGif: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2.6-sunburst": {
    model: "gpt-image-2.6-sunburst",
    supportsQuality: true,
    supportsGif: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  "gpt-image-2": {
    model: "gpt-image-2-official",
    supportsQuality: true,
    lowerCaseResolution: true,
    useCustomDimensions: true,
    sendAutoSize: true,
  },
  // Call ID is kling-v4-long-image. The body builder omits still-image fields.
  "kling-v4-long-image": { model: "kling-v4-long-image" },
};

export function getApimartImageRequestError(params: {
  model?: string;
  numberOfImages?: number;
  referenceImages?: readonly string[];
}): string | undefined {
  const field = singleImageRequestIssue(params);
  if (field) return `Unsupported ${field} for ${params.model}`;
  const inputs = params.referenceImages?.length ?? 0;
  const outputs = params.numberOfImages ?? 1;
  if (params.model === "seedream-4.5" && !inputs && outputs > 1) {
    return "APIMart Seedream 4.5 requires a reference image for multiple outputs. Select one image or add a reference.";
  }
  if (
    (params.model === "seedream-4.5" || params.model === "seedream-5-lite") &&
    inputs + outputs > 15
  ) {
    return "APIMart Seedream supports up to 15 reference and output images combined.";
  }
  if (params.model === "flux-2-pro" && inputs > 8) {
    return "APIMart FLUX.2 Pro supports up to 8 reference images.";
  }
  return undefined;
}

/** APIMart may list a `doubao-` prefixed alias while the adapter keeps its own prefix. */
export function canonicalApimartImageSlug(slug: string): string {
  return slug.replace(/^doubao-/, "").replace(/^seedream-4\.5$/, "seedream-4-5");
}

/** Provider slugs the product routes through this adapter. */
export function mappedApimartImageSlugs(): string[] {
  return [...new Set(Object.values(APIMART_IMAGE_MODEL_CONFIGS).map((config) => config.model))]
    .map(canonicalApimartImageSlug)
    .sort();
}

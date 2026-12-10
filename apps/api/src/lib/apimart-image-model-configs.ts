/**
 * Berryon image model id → APIMart image model slug.
 *
 * Keep this provider catalog in one place: the API adapter builds request bodies from it and
 * `scripts/check-model-catalog.ts` diffs the live `GET /v1/models` catalog against it. When
 * APIMart gains or drops an image model, the drift check reports it before users hit a 400.
 *
 * Supplier cost context lives in docs/pricing/2026-05-24-apimart-generation-supplier-costs.md.
 * User-facing prices live in shared pricing profiles, not here.
 * GPT uses APIMart's official routes here because the cheaper generic GPT routes do not expose
 * the same quality/custom-dimension surface we need to preserve.
 */
export interface ApimartModelConfig {
  model: string;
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
  "nano-banana-pro": { model: APIMART_NANO_BANANA_PRO_MODEL },
  "seedream-5-lite": { model: "doubao-seedream-5-0-lite" },
  "seedream-5-pro": { model: "doubao-seedream-5-0-pro" },
  "seedream-5.5": { model: "seedream-5-5" },
  "kling-v4-image": { model: "kling-v4-image", sendAutoSize: true },
  "flux-2-pro": { model: "flux-2-pro" },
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

/** APIMart may list a `doubao-` prefixed alias while the adapter keeps its own prefix. */
export function canonicalApimartImageSlug(slug: string): string {
  return slug.replace(/^doubao-/, "");
}

/** Provider slugs the product routes through this adapter. */
export function mappedApimartImageSlugs(): string[] {
  return [...new Set(Object.values(APIMART_IMAGE_MODEL_CONFIGS).map((config) => config.model))]
    .map(canonicalApimartImageSlug)
    .sort();
}

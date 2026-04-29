import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import {
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_RESOLUTION,
  type EditMode,
  type ImageModel,
  type MediaMode,
  type VideoModelOption,
} from "@/stores/ai-store-constants";
import type {
  AIModel,
  AspectRatio,
  ImageQuality,
  ImageSize,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import {
  IMAGE_MODEL_REGISTRY,
  getImageModelConfig,
  validateGptImage2Dimensions,
} from "@repo/shared";
import type { TFunction } from "i18next";

export function getSelectedImageIds(selection: SelectionState): string[] {
  if (selection.type === "single-image") return [selection.shapeId];
  if (selection.type === "single-placeholder") return [selection.shapeId];
  if (selection.type === "multi-image") return selection.images.map((img) => img.id);
  return [];
}

export function getSelectedImageUrls(selection: SelectionState): string[] {
  if (selection.type === "single-image") return [selection.image.src];
  if (selection.type === "multi-image") return selection.images.map((img) => img.src);
  return [];
}

export function getFloatingActionBarPlaceholder(
  selection: SelectionState,
  editMode: EditMode,
  isVideo: boolean,
  t: TFunction<"canvas">,
) {
  if (editMode === "inpaint") return t("actionBar.placeholderInpaint");
  if (isVideo) {
    return selection.type === "single-image"
      ? t("actionBar.placeholderVideoFromImage")
      : t("actionBar.placeholderVideo");
  }

  return selection.type === "single-placeholder"
    ? t("actionBar.placeholderImage")
    : t("actionBar.placeholderVariation");
}

export function getFloatingActionBarContextLabel(
  selection: SelectionState,
  editMode: EditMode,
  t: TFunction<"canvas">,
) {
  const referenceCount =
    selection.type === "single-image" ? 1 : selection.type === "multi-image" ? selection.count : 0;

  if (editMode === "inpaint") {
    return t("actionBar.contextInpaint");
  }

  if (selection.type === "single-image" || selection.type === "multi-image") {
    return t("actionBar.contextReferenceEdit", { count: referenceCount });
  }

  return selection.type === "single-placeholder"
    ? t("actionBar.contextContinueDraft")
    : t("actionBar.contextStartGenerate");
}

/**
 * Deterministic identity key for a selection. Used by FloatingActionBar's
 * parent to drive React `key={...}` remount semantics: whenever this key
 * changes, the bar component is thrown away and re-initialized from the new
 * selection.
 */
export function getSelectionKey(selection: SelectionState): string {
  switch (selection.type) {
    case "none":
      return "none";
    case "single-image":
      return `si:${selection.shapeId}`;
    case "single-video":
      return `sv:${selection.shapeId}`;
    case "single-placeholder":
      return `sp:${selection.shapeId}`;
    case "multi-image":
      // Sort ids so the key is order-independent. tldraw's getSelectedShapes()
      // does not guarantee stable ordering across re-selection of the same
      // set (marquee-select vs. shift-click produces different orders), so
      // joining unsorted ids would make the same logical selection produce
      // different keys, triggering spurious remounts that silently reset the
      // user's in-progress generation params.
      return `mi:${selection.images
        .map((i) => i.id)
        .sort()
        .join(",")}`;
    case "single-storyboard-table":
      return `st:${selection.shapeId}`;
    case "mixed":
      return `mx:${selection.count}`;
  }
}

// ---------------------------------------------------------------------------
// Initial generation params derivation
// ---------------------------------------------------------------------------

/**
 * The flat shape of generation params owned by FloatingActionBar's local
 * state. This is the single source of truth for what the bar renders AND
 * what it sends to useGenerationHandlers on submit. All base fields are always
 * populated — image-mode fields and video-mode fields coexist so the user
 * can flip `mediaMode` without losing the other mode's defaults.
 */
export interface DerivedParams {
  currentModel: ImageModel;
  currentVideoModel: VideoModelOption;
  mediaMode: MediaMode;
  aspectRatio: AspectRatio;
  videoAspectRatio: VideoAspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
  /**
   * Quality tier, populated only when currentModel has supportsQuality.
   * Undefined otherwise — do NOT default to a value for non-supporting
   * models, so useGenerationHandlers can safely spread it into the request.
   */
  quality?: ImageQuality;
  /** Custom dimensions, populated only for gpt-image-2 (supportsCustomDimensions). */
  width?: number;
  height?: number;
}

// Derive image-side defaults through clampImageParamsForModel so the default
// model's supportsQuality / supportsCustomDimensions constraints are honored.
// Hardcoding `quality: undefined` here used to ship gpt-image-2 requests
// without a quality field when the bar fell back to HARDCODED_DEFAULTS (e.g.
// "start generate" placeholder with no meta), which the backend rejects with
// "Model GPT Image 2 requires quality". Routing through the clamp helper
// fixes quality AND width/height at the same time, and keeps this future-proof
// if DEFAULT_MODEL changes.
const DEFAULT_MODEL_CLAMP = clampImageParamsForModel(DEFAULT_MODEL, {});

const HARDCODED_DEFAULTS: DerivedParams = {
  currentModel: DEFAULT_MODEL,
  currentVideoModel: DEFAULT_VIDEO_MODEL,
  mediaMode: "image",
  videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
  videoDuration: DEFAULT_VIDEO_DURATION,
  videoResolution: DEFAULT_VIDEO_RESOLUTION,
  ...DEFAULT_MODEL_CLAMP,
};

/** True when `id` is a real entry in IMAGE_MODEL_REGISTRY. */
function isKnownImageModelId(id: string): id is AIModel {
  return id in IMAGE_MODEL_REGISTRY;
}

/**
 * Desired image-side params the caller would like if the model allowed it.
 * Every field is optional — missing fields fall back to the model's first
 * supported option.
 */
export interface ImageParamsWish {
  aspectRatio?: AspectRatio;
  imageSize?: ImageSize;
  numberOfImages?: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}

/**
 * Clamp a set of desired image params to what the given model supports.
 *
 * This is the single source of truth for "what's a legal combo for this
 * model" — it's used by `deriveImageParamsFromMeta` when deriving initial
 * state from a shape's `meta`, and by FloatingActionBar's `setCurrentModel`
 * when the user switches models mid-session. Both paths must agree, so both
 * go through this helper.
 *
 * Policy: if the wish is unsupported, fall back to the model's first
 * supported option for aspectRatio/imageSize, and clamp numberOfImages to
 * `[1, model.maxImages]` for supportsN=true models or force 1 otherwise.
 * This mirrors what the old `useAIStore.setCurrentModel` used to do before
 * the fields moved to component-local state.
 */
export function clampImageParamsForModel(
  model: ImageModel,
  wish: ImageParamsWish,
): {
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality: ImageQuality | undefined;
  width: number | undefined;
  height: number | undefined;
} {
  const aspectRatio =
    wish.aspectRatio && model.supportedAspectRatios.includes(wish.aspectRatio)
      ? wish.aspectRatio
      : (model.supportedAspectRatios[0] as AspectRatio);

  const imageSize =
    wish.imageSize && model.supportedSizes.includes(wish.imageSize)
      ? wish.imageSize
      : (model.supportedSizes[0] as ImageSize);

  const rawN = wish.numberOfImages ?? DEFAULT_NUMBER_OF_IMAGES;
  const numberOfImages = model.supportsN ? Math.max(1, Math.min(rawN, model.maxImages)) : 1;

  // Quality: only set when the model declares supportsQuality. Default
  // "medium" when the model supports it but the caller didn't supply one.
  // Otherwise undefined, regardless of what the caller passed.
  const quality: ImageQuality | undefined = model.supportsQuality
    ? (wish.quality ?? "medium")
    : undefined;

  // Width/height: only for supportsCustomDimensions models. Run the shared
  // validator; reset to 1024×1024 on any violation or missing value.
  let width: number | undefined;
  let height: number | undefined;
  if (model.supportsCustomDimensions) {
    const wishW = wish.width ?? 1024;
    const wishH = wish.height ?? 1024;
    const ok = validateGptImage2Dimensions(wishW, wishH) === null;
    width = ok ? wishW : 1024;
    height = ok ? wishH : 1024;
  }

  return { aspectRatio, imageSize, numberOfImages, quality, width, height };
}

export interface VideoParamsWish {
  videoAspectRatio?: VideoAspectRatio;
  videoDuration?: number;
  videoResolution?: VideoResolution;
}

export function clampVideoParamsForModel(
  model: VideoModelOption,
  wish: VideoParamsWish,
): {
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;
  videoResolution: VideoResolution | undefined;
} {
  const videoAspectRatio =
    wish.videoAspectRatio && model.supportedAspectRatios.includes(wish.videoAspectRatio)
      ? wish.videoAspectRatio
      : (model.supportedAspectRatios[0] as VideoAspectRatio);

  const videoDuration =
    wish.videoDuration && model.supportedDurations.includes(wish.videoDuration)
      ? wish.videoDuration
      : model.supportedDurations[0];

  const supportedResolutions = model.supportedResolutions;
  let videoResolution: VideoResolution | undefined;
  if (supportedResolutions && supportedResolutions.length > 0) {
    if (wish.videoResolution && supportedResolutions.includes(wish.videoResolution)) {
      videoResolution = wish.videoResolution;
    } else if (supportedResolutions.includes(DEFAULT_VIDEO_RESOLUTION)) {
      videoResolution = DEFAULT_VIDEO_RESOLUTION;
    } else {
      videoResolution = supportedResolutions[0];
    }
  }

  return { videoAspectRatio, videoDuration, videoResolution };
}

/**
 * Clamp an ImageMeta to what the given image model supports. Delegates to
 * `clampImageParamsForModel` so there's exactly one fallback policy in the
 * codebase.
 */
function deriveImageParamsFromMeta(meta: ImageMeta): DerivedParams {
  const modelId = meta.modelId;
  if (!modelId || typeof modelId !== "string" || !isKnownImageModelId(modelId)) {
    return HARDCODED_DEFAULTS;
  }
  const model = getImageModelConfig(modelId);

  const metaQuality =
    typeof meta.quality === "string" && ["low", "medium", "high"].includes(meta.quality)
      ? (meta.quality as ImageQuality)
      : undefined;

  const metaWidth = typeof meta.requestedWidth === "number" ? meta.requestedWidth : undefined;
  const metaHeight = typeof meta.requestedHeight === "number" ? meta.requestedHeight : undefined;

  const clamped = clampImageParamsForModel(model, {
    aspectRatio:
      typeof meta.aspectRatio === "string" ? (meta.aspectRatio as AspectRatio) : undefined,
    imageSize: typeof meta.imageSize === "string" ? (meta.imageSize as ImageSize) : undefined,
    numberOfImages: typeof meta.numberOfImages === "number" ? meta.numberOfImages : undefined,
    quality: metaQuality,
    width: metaWidth,
    height: metaHeight,
  });

  return {
    ...HARDCODED_DEFAULTS,
    currentModel: model,
    mediaMode: "image",
    ...clamped,
  };
}

/**
 * Pure derivation of the bar's initial generation params from the current
 * selection. No hooks, no store reads — callable from `useState` initializer
 * and cheap to test. Every exit path returns a full `DerivedParams` object
 * so the caller never has to merge with a separate default set.
 */
export function deriveInitialParams(selection: SelectionState): DerivedParams {
  switch (selection.type) {
    case "single-image": {
      const meta = selection.image.meta;
      return meta ? deriveImageParamsFromMeta(meta) : HARDCODED_DEFAULTS;
    }
    case "single-placeholder": {
      if (selection.mediaType === "video") {
        // Video placeholders ignore image-side meta and open straight into
        // the video defaults. If we ever start persisting video params onto
        // placeholder meta, this is the branch to extend.
        return { ...HARDCODED_DEFAULTS, mediaMode: "video" };
      }
      return selection.meta ? deriveImageParamsFromMeta(selection.meta) : HARDCODED_DEFAULTS;
    }
    case "multi-image": {
      const first = selection.images[0];
      return first?.meta ? deriveImageParamsFromMeta(first.meta) : HARDCODED_DEFAULTS;
    }
    case "single-video":
      // Current SelectionState doesn't carry video meta, so we fall back to
      // video defaults. If a richer SelectionState adds meta later, extend
      // this branch with a `deriveVideoParamsFromMeta` mirror of the image
      // helper.
      return { ...HARDCODED_DEFAULTS, mediaMode: "video" };
    default:
      return HARDCODED_DEFAULTS;
  }
}

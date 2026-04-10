import type { SelectionState } from "@/hooks/use-selection-state";
import type { ImageMeta } from "@/lib/image-assets";
import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_IMAGE_SIZE,
  DEFAULT_MODEL,
  DEFAULT_NUMBER_OF_IMAGES,
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  DEFAULT_VIDEO_MODEL,
  type EditMode,
  type ImageModel,
  type MediaMode,
  type VideoModelOption,
} from "@/stores/ai-store-constants";
import type { AIModel, AspectRatio, ImageSize, VideoAspectRatio } from "@repo/shared";
import { IMAGE_MODEL_REGISTRY, getImageModelConfig } from "@repo/shared";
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
      return `mi:${selection.images.map((i) => i.id).join(",")}`;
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
 * what it sends to useGenerationHandlers on submit. All 8 fields are always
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
}

const HARDCODED_DEFAULTS: DerivedParams = {
  currentModel: DEFAULT_MODEL,
  currentVideoModel: DEFAULT_VIDEO_MODEL,
  mediaMode: "image",
  aspectRatio: DEFAULT_ASPECT_RATIO,
  videoAspectRatio: DEFAULT_VIDEO_ASPECT_RATIO,
  imageSize: DEFAULT_IMAGE_SIZE,
  numberOfImages: DEFAULT_NUMBER_OF_IMAGES,
  videoDuration: DEFAULT_VIDEO_DURATION,
};

/** True when `id` is a real entry in IMAGE_MODEL_REGISTRY. */
function isKnownImageModelId(id: string): id is AIModel {
  return id in IMAGE_MODEL_REGISTRY;
}

/**
 * Clamp an ImageMeta to what the given image model supports. If meta carries
 * a value the model doesn't support (e.g. old seedream-4.5 images persisted
 * with `1K`), fall back to the model's first supported option rather than
 * keep the illegal value. The same clamping policy is applied on the
 * setter side inside FloatingActionBar's `setCurrentModel`, so model
 * switches mid-session also land on legal combinations.
 */
function deriveImageParamsFromMeta(meta: ImageMeta): DerivedParams {
  const modelId = meta.modelId;
  if (!modelId || typeof modelId !== "string" || !isKnownImageModelId(modelId)) {
    return HARDCODED_DEFAULTS;
  }
  const model = getImageModelConfig(modelId);

  const metaAspect =
    typeof meta.aspectRatio === "string" ? (meta.aspectRatio as AspectRatio) : undefined;
  const aspectRatio =
    metaAspect && model.supportedAspectRatios.includes(metaAspect)
      ? metaAspect
      : (model.supportedAspectRatios[0] as AspectRatio);

  const metaSize = typeof meta.imageSize === "string" ? (meta.imageSize as ImageSize) : undefined;
  const imageSize =
    metaSize && model.supportedSizes.includes(metaSize)
      ? metaSize
      : (model.supportedSizes[0] as ImageSize);

  const rawN =
    typeof meta.numberOfImages === "number" ? meta.numberOfImages : DEFAULT_NUMBER_OF_IMAGES;
  const numberOfImages = model.supportsN ? Math.max(1, Math.min(rawN, model.maxImages)) : 1;

  return {
    ...HARDCODED_DEFAULTS,
    currentModel: model,
    mediaMode: "image",
    aspectRatio,
    imageSize,
    numberOfImages,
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

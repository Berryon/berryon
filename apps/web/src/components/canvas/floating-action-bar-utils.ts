import type { AIModel, AspectRatio, ImageQuality, ImageSize } from "@repo/shared";
import { getImageModelConfig, IMAGE_MODEL_REGISTRY } from "@repo/shared";
import type { TFunction } from "i18next";
import type { SelectionState } from "@/hooks/use-selection-state";
import {
  clampImageParamsForModel,
  clampVideoParamsForModel,
  createDefaultGenerationParams,
  type GenerationParams,
} from "@/lib/generation-params";
import type { ImageMeta } from "@/lib/image-assets";
import type { EditMode } from "@/stores/ai-store-constants";
import { GPT2_PRESETS } from "./gpt-image-size-input-utils";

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

/** Prompt used when a mask is painted but no inpaint instruction is typed (1-click eraser). */
export const DEFAULT_INPAINT_REMOVAL_PROMPT =
  "Seamlessly remove the masked object or blemish and reconstruct the surrounding background with matching texture, color, and lighting.";

/** Keys under `imageTools.quickEditChips` rendered as one-tap prompt suggestions. */
export const QUICK_EDIT_CHIP_KEYS = ["brighten", "background", "style"] as const;
export type QuickEditChipKey = (typeof QUICK_EDIT_CHIP_KEYS)[number];

/**
 * `isQuickEditMode` covers both the legacy remix session and the universal
 * Quick edit / Motion session: either one opens the bar below a single image.
 * A bare image selection stays clean until one of them (or inpaint) is active.
 */
export function shouldShowFloatingActionBar(
  selection: SelectionState,
  isDragging: boolean,
  editMode: EditMode,
  isQuickEditMode: boolean,
): boolean {
  if (isDragging) return false;
  if (editMode === "inpaint") return selection.type === "single-image";
  if (editMode !== "normal") return false;
  if (isQuickEditMode) return selection.type === "single-image";
  return selection.type === "single-placeholder" && selection.meta?.source === "draft";
}

export function shouldShowVideoEditBar(
  selection: SelectionState,
  isDragging: boolean,
  editMode: EditMode,
  activeShapeId: string | null,
): boolean {
  return (
    !isDragging &&
    editMode === "normal" &&
    selection.type === "single-video" &&
    selection.shapeId === activeShapeId
  );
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
export type DerivedParams = GenerationParams;
export { clampImageParamsForModel, clampVideoParamsForModel };

const HARDCODED_DEFAULTS: DerivedParams = createDefaultGenerationParams();
const DERIVABLE_ASPECT_RATIOS: readonly AspectRatio[] = [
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
const ALL_ASPECT_RATIOS: readonly AspectRatio[] = ["auto", ...DERIVABLE_ASPECT_RATIOS];

/** True when `id` is a real entry in IMAGE_MODEL_REGISTRY. */
function isKnownImageModelId(id: string): id is AIModel {
  return id in IMAGE_MODEL_REGISTRY;
}

function isAspectRatio(value: unknown): value is AspectRatio {
  return typeof value === "string" && ALL_ASPECT_RATIOS.includes(value as AspectRatio);
}

function getFiniteDimension(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function getMetaDimensions(meta: ImageMeta): { width: number; height: number } | null {
  const requestedWidth = getFiniteDimension(meta.requestedWidth);
  const requestedHeight = getFiniteDimension(meta.requestedHeight);
  if (requestedWidth && requestedHeight) {
    return { width: requestedWidth, height: requestedHeight };
  }

  const originalWidth = getFiniteDimension(meta.originalWidth);
  const originalHeight = getFiniteDimension(meta.originalHeight);
  if (originalWidth && originalHeight) {
    return { width: originalWidth, height: originalHeight };
  }

  return null;
}

function parseAspectRatio(value: AspectRatio): { width: number; height: number } | null {
  if (value === "auto") return null;
  const [widthPart, heightPart] = value.split(":");
  const width = Number(widthPart);
  const height = Number(heightPart);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function deriveNearestAspectRatio(width: number, height: number): AspectRatio | undefined {
  const targetRatio = width / height;
  let bestRatio: AspectRatio | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of DERIVABLE_ASPECT_RATIOS) {
    const parsed = parseAspectRatio(candidate);
    if (!parsed) continue;
    const candidateRatio = parsed.width / parsed.height;
    const distance = Math.abs(Math.log(targetRatio / candidateRatio));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestRatio = candidate;
    }
  }

  return bestRatio;
}

function getAspectRatioFromMeta(meta: ImageMeta): AspectRatio | undefined {
  if (isAspectRatio(meta.aspectRatio)) {
    return meta.aspectRatio;
  }

  const dimensions = getMetaDimensions(meta);
  return dimensions ? deriveNearestAspectRatio(dimensions.width, dimensions.height) : undefined;
}

function getGptImage2AspectDimensions(aspectRatio: unknown): {
  width: number;
  height: number;
} | null {
  if (typeof aspectRatio !== "string") return null;
  const preset = GPT2_PRESETS.find((item) => item.label === aspectRatio);
  return preset ? { width: preset.width, height: preset.height } : null;
}

function getCustomDimensionsFromMeta(meta: ImageMeta): {
  width: number | undefined;
  height: number | undefined;
} {
  const dimensions = getMetaDimensions(meta);
  if (dimensions) {
    return dimensions;
  }

  return {
    width: getGptImage2AspectDimensions(meta.aspectRatio)?.width,
    height: getGptImage2AspectDimensions(meta.aspectRatio)?.height,
  };
}

/**
 * Clamp an ImageMeta to what the given image model supports. Delegates to
 * `clampImageParamsForModel` so there's exactly one fallback policy in the
 * codebase.
 */
function deriveImageParamsFromMeta(meta: ImageMeta): DerivedParams {
  const modelId = meta.modelId;
  const model =
    modelId && typeof modelId === "string" && isKnownImageModelId(modelId)
      ? getImageModelConfig(modelId)
      : HARDCODED_DEFAULTS.currentModel;

  const metaQuality =
    typeof meta.quality === "string" && ["low", "medium", "high"].includes(meta.quality)
      ? (meta.quality as ImageQuality)
      : undefined;

  const metaDimensions = model.supportsCustomDimensions
    ? getCustomDimensionsFromMeta(meta)
    : { width: undefined, height: undefined };
  const metaAspectRatio = getAspectRatioFromMeta(meta);

  const clamped = clampImageParamsForModel(model, {
    aspectRatio: metaAspectRatio,
    imageSize: typeof meta.imageSize === "string" ? (meta.imageSize as ImageSize) : undefined,
    numberOfImages: typeof meta.numberOfImages === "number" ? meta.numberOfImages : undefined,
    quality: metaQuality,
    width: metaDimensions.width,
    height: metaDimensions.height,
    midjourneyOptions: meta.midjourneyOptions,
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

// ---------------------------------------------------------------------------
// Viewport-safe geometry for floating image tools
// ---------------------------------------------------------------------------

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DockInsets {
  agentOpen: boolean;
  agentWidth: number;
  agentSide: "left" | "right";
  /** Width of the left resource drawer when open, else 0. */
  leftDrawerWidth: number;
  /** Width of the right drawer when open, else 0. */
  rightDrawerWidth: number;
}

/**
 * Shrinks the canvas viewport by every docked surface (Agent panel on either
 * side, left resource drawer, right drawer) so floating tools never sit under them.
 */
export function getToolbarSafeViewport(canvas: ScreenRect, insets: DockInsets): ScreenRect {
  const agentInset = insets.agentOpen ? Math.min(Math.max(insets.agentWidth, 0), canvas.w) : 0;
  const left = (insets.agentSide === "left" ? agentInset : 0) + Math.max(insets.leftDrawerWidth, 0);
  const right =
    (insets.agentSide === "right" ? agentInset : 0) + Math.max(insets.rightDrawerWidth, 0);
  const width = Math.max(0, canvas.w - left - right);
  return { x: canvas.x + left, y: canvas.y, w: width, h: canvas.h };
}

/**
 * Places a fixed-width card 16px to the right of an image's screen bounds.
 * Flips to the left when the right side is tight, and falls back to sitting
 * inside the image's right edge; the result is always clamped to `viewport`.
 */
export function computeSideCardPosition(
  image: { left: number; top: number; right: number; bottom: number },
  card: { width: number; height: number },
  viewport: ScreenRect,
  gap = 16,
  edge = 8,
): { left: number; top: number } {
  const minLeft = viewport.x + edge;
  const maxLeft = viewport.x + viewport.w - edge - card.width;
  let left = image.right + gap;
  if (left > maxLeft) {
    const flipped = image.left - gap - card.width;
    left = flipped >= minLeft ? flipped : image.right - card.width - gap;
  }
  left = maxLeft < minLeft ? minLeft : Math.max(minLeft, Math.min(left, maxLeft));

  const minTop = viewport.y + edge;
  const maxTop = viewport.y + viewport.h - edge - card.height;
  const top = maxTop < minTop ? minTop : Math.max(minTop, Math.min(image.top, maxTop));
  return { left, top };
}

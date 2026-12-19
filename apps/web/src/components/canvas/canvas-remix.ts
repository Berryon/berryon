import type {
  AIModel,
  AspectRatio,
  GenerationTaskSummary,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
} from "@repo/shared";
import {
  extractImageTaskPayload,
  getImageModelConfig,
  taggedGeneratePayloadSchema,
  validateGptImage2Dimensions,
} from "@repo/shared";
import type { SelectionState } from "@/hooks/use-selection-state";
import { readGenerationBinding } from "@/lib/generation-binding";
import {
  clampVideoInputModeForModel,
  DEFAULT_MIDJOURNEY_OPTIONS,
  type GenerationParams,
} from "@/lib/generation-params";
import { isVideoModelIdAvailable, resolveVideoModelConfig } from "@/lib/video-model-catalog";
import { IMAGE_MODELS } from "@/stores/ai-store-constants";
import type { GenerationTaskStoreUpdate } from "@/stores/generation-task-store-utils";
import { getSelectedImageUrls } from "./floating-action-bar-utils";
import { resolveReferenceImageUrls } from "./reference-image-resolver";
import type { RefImage } from "./reference-image-row";

export interface CanvasRemixDraft {
  sourceTaskId: string;
  sourceShapeId: string;
  prompt: string;
  negativePrompt?: string;
  model: AIModel;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  referenceImages: string[];
  quality?: ImageQuality;
  width?: number;
  height?: number;
  midjourneyOptions?: MidjourneyOptions;
}

export type CanvasRemixDraftResult =
  | { ok: true; draft: CanvasRemixDraft }
  | { ok: false; reason: "not-generate" | "invalid-payload" | "unsupported-settings" };

export interface CanvasRemixCandidate {
  taskId: string;
  sourceShapeId: string;
}

export type CanvasRemixResolution =
  | { status: "eligible"; draft: CanvasRemixDraft }
  | { status: "ineligible" }
  | { status: "stale" };

interface CanvasRemixResolverDependencies {
  getTask: (taskId: string) => GenerationTaskSummary | undefined;
  refreshTasks: (
    taskIds: string[],
    options?: { includePayload?: boolean },
  ) => Promise<GenerationTaskStoreUpdate[]>;
  isCurrent: () => boolean;
}

interface CanvasImageRequestContextInput {
  selection: SelectionState;
  manualReferenceImages: string[];
  orderedReferenceImages?: string[];
  activeMoodboardId?: string | null;
  remixDraft?: CanvasRemixDraft | null;
}

export interface CanvasImageRequestContext {
  referenceImages: string[];
  negativePrompt: string | undefined;
  moodboardId: string | undefined;
}

interface ShouldRestoreCanvasRemixPromptInput {
  submittedDraft: CanvasRemixDraft;
  activeDraft: CanvasRemixDraft | null | undefined;
  currentPrompt: string;
  submittedRequestToken: number;
  activeRequestToken: number;
}

function hasSupportedSettings(payload: {
  model: AIModel;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality?: ImageQuality;
  width?: number;
  height?: number;
}): boolean {
  const model = getImageModelConfig(payload.model);
  if (!model.supportedSizes.includes(payload.imageSize)) return false;
  if (payload.numberOfImages > model.maxImages) return false;
  if (model.fixedOutputCount && payload.numberOfImages !== model.fixedOutputCount) return false;
  if (!model.supportsN && !model.fixedOutputCount && payload.numberOfImages > 1) return false;
  if (model.supportsQuality && !payload.quality) return false;

  if (model.supportsCustomDimensions) {
    if (payload.aspectRatio === "auto") {
      return payload.width === undefined && payload.height === undefined;
    }
    if (!payload.width || !payload.height) return false;
    return validateGptImage2Dimensions(payload.width, payload.height) === null;
  }

  return model.supportedAspectRatios.includes(payload.aspectRatio);
}

export function buildCanvasRemixDraft(
  task: GenerationTaskSummary,
  sourceShapeId: string,
): CanvasRemixDraftResult {
  if (task.type !== "image_generate") {
    return { ok: false, reason: "not-generate" };
  }

  let extracted: ReturnType<typeof extractImageTaskPayload>;
  try {
    extracted = extractImageTaskPayload(task.requestPayload);
  } catch {
    return { ok: false, reason: "invalid-payload" };
  }

  if (extracted.operation !== "generate") {
    return { ok: false, reason: "not-generate" };
  }

  const parsed = taggedGeneratePayloadSchema.safeParse(extracted);
  if (!parsed.success) {
    return { ok: false, reason: "invalid-payload" };
  }

  const payload = parsed.data.payload;
  if (!hasSupportedSettings(payload)) {
    return { ok: false, reason: "unsupported-settings" };
  }

  return {
    ok: true,
    draft: {
      sourceTaskId: task.id,
      sourceShapeId,
      prompt: payload.prompt,
      ...(payload.negativePrompt ? { negativePrompt: payload.negativePrompt } : {}),
      model: payload.model,
      aspectRatio: payload.aspectRatio,
      imageSize: payload.imageSize,
      numberOfImages: payload.numberOfImages,
      referenceImages: [...(payload.referenceImages ?? [])],
      ...(payload.quality ? { quality: payload.quality } : {}),
      ...(payload.width ? { width: payload.width } : {}),
      ...(payload.height ? { height: payload.height } : {}),
      ...(payload.midjourneyOptions ? { midjourneyOptions: { ...payload.midjourneyOptions } } : {}),
    },
  };
}

export function getCanvasRemixCandidate(selection: SelectionState): CanvasRemixCandidate | null {
  if (selection.type !== "single-image") return null;

  const meta = selection.image.meta;
  if (meta?.source !== "ai-generated" || !meta.prompt?.trim()) return null;

  const binding = readGenerationBinding(meta);
  if (!binding || (binding.status !== "applied" && binding.status !== "succeeded")) return null;

  return {
    taskId: binding.taskId,
    sourceShapeId: selection.shapeId,
  };
}

export async function resolveCanvasRemixDraft(
  candidate: CanvasRemixCandidate,
  dependencies: CanvasRemixResolverDependencies,
): Promise<CanvasRemixResolution> {
  const { getTask, refreshTasks, isCurrent } = dependencies;
  let task = getTask(candidate.taskId);

  if (!task) {
    try {
      const refreshed = await refreshTasks([candidate.taskId], { includePayload: true });
      if (!isCurrent()) return { status: "stale" };
      const matching = refreshed.find(
        (item): item is GenerationTaskSummary =>
          item.id === candidate.taskId && "requestPayload" in item,
      );
      task = matching;
    } catch {
      return isCurrent() ? { status: "ineligible" } : { status: "stale" };
    }
  }

  if (!isCurrent()) return { status: "stale" };
  if (!task) return { status: "ineligible" };

  const result = buildCanvasRemixDraft(task, candidate.sourceShapeId);
  return result.ok ? { status: "eligible", draft: result.draft } : { status: "ineligible" };
}

export function getCanvasImageRequestContext({
  selection,
  manualReferenceImages,
  orderedReferenceImages,
  activeMoodboardId,
  remixDraft,
}: CanvasImageRequestContextInput): CanvasImageRequestContext {
  if (remixDraft) {
    return {
      referenceImages: [...remixDraft.referenceImages],
      negativePrompt: remixDraft.negativePrompt,
      moodboardId: undefined,
    };
  }

  return {
    referenceImages: orderedReferenceImages ?? [
      ...getSelectedImageUrls(selection),
      ...manualReferenceImages,
    ],
    negativePrompt: undefined,
    moodboardId: activeMoodboardId || undefined,
  };
}

export function getCanvasImageQuoteReferenceCount(
  referenceImages: readonly string[],
  moodboardReferenceImages: readonly string[] = [],
  limit = 14,
) {
  return Math.min(
    new Set([...referenceImages, ...moodboardReferenceImages].filter(Boolean)).size,
    limit,
  );
}

export function resolveCanvasManualReferenceUrls(
  manualReferenceImages: RefImage[],
  remixDraft?: CanvasRemixDraft | null,
): string[] {
  return remixDraft ? [] : resolveReferenceImageUrls(manualReferenceImages);
}

export function createCanvasRemixParams(
  current: GenerationParams,
  draft: CanvasRemixDraft,
): GenerationParams {
  const currentModel =
    IMAGE_MODELS.find((model) => model.id === draft.model) ?? current.currentModel;
  return {
    ...current,
    mediaMode: "image",
    currentModel,
    aspectRatio: draft.aspectRatio,
    imageSize: draft.imageSize,
    numberOfImages: draft.numberOfImages,
    quality: draft.quality,
    width: draft.width,
    height: draft.height,
    midjourneyOptions: {
      ...(draft.midjourneyOptions ?? DEFAULT_MIDJOURNEY_OPTIONS),
    },
  };
}

export function createCanvasRemixReferenceImages(draft: CanvasRemixDraft): RefImage[] {
  return draft.referenceImages.map((src, index) => ({
    id: `remix:${draft.sourceTaskId}:${index}`,
    src,
    locked: true,
  }));
}

export type CanvasQuickEditMode = "image" | "video";

/** Quick edit / Motion work on every settled single image, whether or not it has a task recipe. */
export function isCanvasQuickEditEligible(selection: SelectionState): boolean {
  if (selection.type !== "single-image") return false;
  const source = selection.image.meta?.source;
  return (
    source !== "uploading" &&
    source !== "generating" &&
    source !== "decomposing" &&
    source !== "draft"
  );
}

/**
 * Params the bar switches to when Quick edit (`image`) or Motion (`video`) opens.
 * Images with a recipe inherit its settings; everything else keeps the bar's own params.
 */
export function createCanvasQuickEditParams(
  current: GenerationParams,
  mode: CanvasQuickEditMode,
  draft?: CanvasRemixDraft | null,
): GenerationParams {
  if (mode === "video") {
    const videoModel = isVideoModelIdAvailable(current.currentVideoModel.id)
      ? (resolveVideoModelConfig(current.currentVideoModel.id) ?? current.currentVideoModel)
      : current.currentVideoModel;
    return {
      ...current,
      mediaMode: "video",
      videoInputMode: clampVideoInputModeForModel(videoModel, "first-frame"),
    };
  }
  return draft ? createCanvasRemixParams(current, draft) : { ...current, mediaMode: "image" };
}

/** Recipe prompt hydrates an empty bar; anything the user already typed wins. */
export function getCanvasQuickEditPrompt(
  currentPrompt: string,
  mode: CanvasQuickEditMode,
  draft?: CanvasRemixDraft | null,
): string {
  if (mode === "video" || !draft || currentPrompt.trim()) return currentPrompt;
  return draft.prompt;
}

export function getCanvasRemixPromptFocusKey(
  isRemixMode: boolean,
  focusRequestKey: number,
): number | undefined {
  return isRemixMode ? focusRequestKey : undefined;
}

export function shouldRestoreCanvasRemixPrompt({
  submittedDraft,
  activeDraft,
  currentPrompt,
  submittedRequestToken,
  activeRequestToken,
}: ShouldRestoreCanvasRemixPromptInput): boolean {
  return (
    activeDraft === submittedDraft &&
    submittedRequestToken === activeRequestToken &&
    currentPrompt.trim().length === 0
  );
}

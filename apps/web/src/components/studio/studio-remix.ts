import type {
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { getTaskMarketingToolMetadata } from "@/site/lib/marketing-tools-api";
import type { StudioImageGeneration, StudioTask, StudioVideoGeneration } from "./studio-api";
import type { StudioReferenceItem, StudioReferenceMediaItem } from "./studio-composer-dock";
import { getStudioTemplate, type StudioTemplate } from "./studio-extension";
import {
  DEFAULT_LONG_IMAGE_OPTIONS,
  DEFAULT_MIDJOURNEY_OPTIONS,
  resolveMaxImageCount,
  resolveStudioImageMaxReferenceImages,
  resolveStudioVideoRatios,
  type StudioImageModelSpec,
  type StudioLongImageState,
  type StudioMediaKind,
  type StudioVideoComposerMode,
  type StudioVideoModelSpec,
  sanitizeMidjourneyOptions,
} from "./studio-models";
import { reconcileVideoClipsForModel } from "./studio-reference-reconcile";

export interface StudioVideoComposerState {
  model: StudioVideoModelSpec;
  mode: StudioVideoComposerMode;
  aspectRatio: VideoAspectRatio;
  duration: number;
  resolution?: VideoResolution;
  audio: boolean;
  startFrame: StudioReferenceItem | null;
  endFrame: StudioReferenceItem | null;
  referenceImages: StudioReferenceItem[];
  referenceVideos: StudioReferenceMediaItem[];
  referenceAudios: StudioReferenceMediaItem[];
}

export interface StudioImageComposerState {
  model: StudioImageModelSpec;
  aspectRatio: AspectRatio;
  size: ImageSize;
  quality: ImageQuality;
  count: number;
  background: ImageBackground;
  width?: number;
  height?: number;
  midjourneyOptions: MidjourneyOptions;
  longImageOptions: StudioLongImageState;
  referenceImages: StudioReferenceItem[];
}

export type StudioComposerState = { kind: StudioMediaKind; prompt: string } & (
  | { target: "video"; video: StudioVideoComposerState }
  | { target: "image"; image: StudioImageComposerState }
);

export type StudioRemix =
  | { type: "composer"; state: StudioComposerState; omittedReferences: number }
  | { type: "template" }
  | { type: "model-unavailable" };

export function getStudioTaskTemplate(task: StudioTask): StudioTemplate | null {
  return getStudioTemplate(getTaskMarketingToolMetadata(task)?.toolSlug);
}

export function getStudioRemixKind(task: StudioTask): "composer" | "template" | null {
  if (getStudioTaskTemplate(task)) return "template";
  const generation = task.generation;
  return (generation?.kind === "image" || generation?.kind === "video") && generation.remixable
    ? "composer"
    : null;
}

function pick<T>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

let remixSlotSeq = 0;
function nextSlotId() {
  remixSlotSeq += 1;
  return `remix-${remixSlotSeq}`;
}

function referenceItem(url: string): StudioReferenceItem {
  return { id: nextSlotId(), previewUrl: url, uploadedUrl: url, uploading: false };
}

function mediaItem(media: { url: string; durationSeconds: number }): StudioReferenceMediaItem {
  return {
    id: nextSlotId(),
    previewName: media.url.split("/").at(-1) ?? "",
    uploadedUrl: media.url,
    durationSeconds: media.durationSeconds,
    uploading: false,
  };
}

function videoState(model: StudioVideoModelSpec, source: StudioVideoGeneration) {
  const usesFrames = Boolean(source.startImage) && model.supportsFramesMode;
  const mode: StudioVideoComposerMode =
    usesFrames || !model.supportsReferenceMode ? "frames" : "reference";
  const startFrame = usesFrames && source.startImage ? referenceItem(source.startImage) : null;
  const endFrame =
    startFrame && model.supportsStartEndFrames && source.endImage
      ? referenceItem(source.endImage)
      : null;
  const usesReferences = mode === "reference";
  const referenceImages = usesReferences
    ? source.referenceImages.slice(0, model.maxReferenceImages).map(referenceItem)
    : [];
  const referenceVideos = usesReferences
    ? reconcileVideoClipsForModel(source.referenceVideos.map(mediaItem), model, "video").kept
    : [];
  const referenceAudios = usesReferences
    ? reconcileVideoClipsForModel(source.referenceAudios.map(mediaItem), model, "audio").kept
    : [];
  const ratios = resolveStudioVideoRatios(
    model,
    mode,
    Boolean(startFrame),
    referenceImages.length > 0,
  );
  const state: StudioVideoComposerState = {
    model,
    mode,
    aspectRatio: pick(ratios, source.aspectRatio, model.defaultRatio),
    duration: pick(model.durations, source.duration, model.defaultDuration),
    resolution:
      model.resolutions.find((item) => item === source.resolution) ?? model.defaultResolution,
    audio: source.generateAudio ?? true,
    startFrame,
    endFrame,
    referenceImages,
    referenceVideos,
    referenceAudios,
  };
  const sourceCount =
    Number(Boolean(source.startImage)) +
    Number(Boolean(source.endImage)) +
    source.referenceImages.length +
    source.referenceVideos.length +
    source.referenceAudios.length;
  const keptCount =
    Number(Boolean(startFrame)) +
    Number(Boolean(endFrame)) +
    referenceImages.length +
    referenceVideos.length +
    referenceAudios.length;
  return { state, omitted: source.missingReferences + sourceCount - keptCount };
}

function longImageState(source: StudioImageGeneration["longImage"]): StudioLongImageState {
  if (!source) return DEFAULT_LONG_IMAGE_OPTIONS;
  return {
    skill: pick(["ecommerce", "webpage"] as const, source.skill, DEFAULT_LONG_IMAGE_OPTIONS.skill),
    length: pick(
      ["short", "medium", "long"] as const,
      source.length,
      DEFAULT_LONG_IMAGE_OPTIONS.length,
    ),
    singleRole: pick(
      ["style", "subject"] as const,
      source.webpageRoles?.length === 1 ? source.webpageRoles[0] : null,
      DEFAULT_LONG_IMAGE_OPTIONS.singleRole,
    ),
  };
}

function imageState(model: StudioImageModelSpec, source: StudioImageGeneration) {
  const longImageOptions = longImageState(source.longImage);
  const maxReferences = resolveStudioImageMaxReferenceImages(model, longImageOptions.skill);
  const referenceImages = source.referenceImages.slice(0, maxReferences).map(referenceItem);
  const size = pick(model.sizes, source.imageSize, model.defaultSize);
  const usesDimensions = model.supportsCustomDimensions && source.aspectRatio !== "auto";
  const state: StudioImageComposerState = {
    model,
    aspectRatio: pick(model.ratios, source.aspectRatio, model.defaultRatio),
    size,
    quality: pick(model.qualities, source.quality, model.defaultQuality),
    count: Math.max(1, Math.min(resolveMaxImageCount(model, size), source.numberOfImages ?? 1)),
    background: pick(["auto", "transparent", "opaque"] as const, source.background, "auto"),
    width: usesDimensions ? (source.width ?? undefined) : undefined,
    height: usesDimensions ? (source.height ?? undefined) : undefined,
    midjourneyOptions: sanitizeMidjourneyOptions(model, {
      ...DEFAULT_MIDJOURNEY_OPTIONS,
      ...source.midjourneyOptions,
    }),
    longImageOptions,
    referenceImages,
  };
  return {
    state,
    omitted: source.missingReferences + source.referenceImages.length - referenceImages.length,
  };
}

export function resolveStudioRemix(
  task: StudioTask,
  models: {
    video: readonly StudioVideoModelSpec[];
    image: readonly StudioImageModelSpec[];
  },
): StudioRemix | null {
  const generation = task.generation;
  if (getStudioTaskTemplate(task)) return { type: "template" };
  if (generation?.kind === "video" && generation.remixable) {
    const model = models.video.find((item) => item.id === task.providerModel);
    if (!model) return { type: "model-unavailable" };
    const { state, omitted } = videoState(model, generation);
    return {
      type: "composer",
      state: { kind: "video", prompt: generation.prompt ?? "", target: "video", video: state },
      omittedReferences: omitted,
    };
  }
  if (generation?.kind === "image" && generation.remixable) {
    const model = models.image.find((item) => item.id === task.providerModel);
    if (!model) return { type: "model-unavailable" };
    const { state, omitted } = imageState(model, generation);
    return {
      type: "composer",
      state: { kind: "image", prompt: generation.prompt ?? "", target: "image", image: state },
      omittedReferences: omitted,
    };
  }
  return null;
}

export function keepUploadedReferences<
  T extends { uploadedUrl?: string; previewUrl?: string; uploading: boolean; probing?: boolean },
>(items: readonly T[]): T[] {
  return items.flatMap((item) =>
    item.uploadedUrl
      ? [
          {
            ...item,
            uploading: false,
            probing: false,
            ...(item.previewUrl ? { previewUrl: item.uploadedUrl } : {}),
          },
        ]
      : [],
  );
}

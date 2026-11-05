import {
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoInputMode,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";

export type ReferenceUploadConfig = {
  max: 1 | 2;
  title: string;
  body: string;
  required?: boolean;
};

export type ReferenceSlot = {
  error: string | null;
  file: File | null;
  fileName: string | null;
  previewUrl: string | null;
  uploading: boolean;
  uploadToken: string | null;
  url: string | null;
};

export type VideoRequestBody = {
  prompt: string;
  model: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  referenceImages?: string[];
  videoInputMode?: VideoInputMode;
  generateAudio?: boolean;
};

export const REFERENCE_SLOT_KEYS = ["reference-primary", "reference-secondary"] as const;

export function createReferenceSlot(): ReferenceSlot {
  return {
    error: null,
    file: null,
    fileName: null,
    previewUrl: null,
    uploading: false,
    uploadToken: null,
    url: null,
  };
}

export function isBlobUrl(value: string | null | undefined) {
  return Boolean(value?.startsWith("blob:"));
}

export function restoreReferenceSlots(
  referenceImages: readonly string[] | undefined,
): ReferenceSlot[] {
  return (referenceImages ?? []).map((url) => ({
    ...createReferenceSlot(),
    previewUrl: url,
    url,
  }));
}

/** Clamp configured upload slots to the selected model's reference-image support. */
export function resolveVideoReferenceSlotCount(
  referenceUpload: ReferenceUploadConfig | undefined,
  model: VideoModel,
): number {
  if (!referenceUpload) return 0;
  const modelLimit = VIDEO_MODEL_REGISTRY[model].maxReferenceImages ?? 0;
  return Math.max(0, Math.min(referenceUpload.max, modelLimit));
}

export function buildMarketingVideoRequestBody(input: {
  prompt: string;
  model: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  referenceImages?: readonly (string | null)[];
  generateAudio?: boolean;
}): VideoRequestBody {
  const referenceImages = (input.referenceImages ?? []).filter((url): url is string =>
    Boolean(url),
  );
  return {
    prompt: input.prompt,
    model: input.model,
    duration: input.duration,
    aspectRatio: input.aspectRatio,
    ...(input.resolution ? { resolution: input.resolution } : {}),
    ...(referenceImages.length ? { referenceImages, videoInputMode: "reference" as const } : {}),
    ...(input.generateAudio === undefined ? {} : { generateAudio: input.generateAudio }),
  };
}

export function isReferenceUploadReady(input: {
  referenceImages: readonly (string | null)[];
  referenceUpload: ReferenceUploadConfig | undefined;
  slotCount: number;
}): boolean {
  if (!input.referenceUpload || input.slotCount === 0) return true;
  if (!input.referenceUpload.required) return true;
  const uploaded = input.referenceImages
    .slice(0, input.slotCount)
    .filter((url): url is string => Boolean(url)).length;
  return uploaded >= input.slotCount;
}

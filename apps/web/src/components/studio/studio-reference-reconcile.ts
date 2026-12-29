import { type KlingLongImageOptions, klingLongImageReferenceIssue } from "@repo/shared";
import {
  clipsFitStudioModelBudget,
  resolveStudioImageMaxReferenceImages,
  type StudioImageModelSpec,
  type StudioMediaKind,
  type StudioVideoComposerMode,
  type StudioVideoModelSpec,
} from "./studio-models";
import type { LocalImageMetadata } from "./studio-upload-helper";

export interface ActiveComposerMediaStatusInput {
  kind: StudioMediaKind;
  videoModel: StudioVideoModelSpec;
  videoComposerMode: StudioVideoComposerMode;
  videoReferenceImages: readonly { uploading: boolean; failed?: boolean }[];
  imageReferenceImages: readonly { uploading: boolean; failed?: boolean }[];
  startFrame: { uploading: boolean; failed?: boolean } | null;
  endFrame: { uploading: boolean; failed?: boolean } | null;
  referenceVideos: readonly { uploading: boolean; failed?: boolean }[];
  referenceAudios: readonly { uploading: boolean; failed?: boolean }[];
}

export function isStudioVideoFramesModeActive(
  videoModel: StudioVideoModelSpec,
  videoComposerMode: StudioVideoComposerMode,
): boolean {
  return (
    (videoComposerMode === "frames" && videoModel.supportsFramesMode) ||
    !videoModel.supportsReferenceMode
  );
}

export function reconcileImageReferencesForModel<
  T extends { id: string; previewUrl: string; probing?: boolean; meta?: LocalImageMetadata },
>(
  items: readonly T[],
  model: StudioImageModelSpec,
  skill: KlingLongImageOptions["skill"],
): {
  kept: T[];
  droppedIncompatible: T[];
  droppedExcess: T[];
  maxRefs: number;
} {
  const maxRefs = resolveStudioImageMaxReferenceImages(model, skill);
  if (model.longImage) {
    const compatible: T[] = [];
    const droppedIncompatible: T[] = [];
    for (const item of items) {
      if (item.probing) {
        compatible.push(item);
      } else if (!item.meta || klingLongImageReferenceIssue(item.meta)) {
        droppedIncompatible.push(item);
      } else {
        compatible.push(item);
      }
    }
    return {
      kept: compatible.slice(0, maxRefs),
      droppedIncompatible,
      droppedExcess: compatible.slice(maxRefs),
      maxRefs,
    };
  }
  return {
    kept: items.slice(0, maxRefs),
    droppedIncompatible: [],
    droppedExcess: items.slice(maxRefs),
    maxRefs,
  };
}

export function formatImageReferenceReconcileNotice(input: {
  droppedIncompatibleCount: number;
  droppedExcessCount: number;
  maxRefs: number;
  modelShortName: string;
  isZh: boolean;
}): string | null {
  const { droppedIncompatibleCount, droppedExcessCount, maxRefs, modelShortName, isZh } = input;
  if (droppedIncompatibleCount > 0 && droppedExcessCount > 0) {
    return isZh
      ? `已移除 ${droppedIncompatibleCount} 张不兼容参考图（Kling 长图仅支持有效尺寸的 JPG/PNG），并按 ${modelShortName} 上限保留前 ${maxRefs} 张（另裁剪 ${droppedExcessCount} 张超量图片）`
      : `Removed ${droppedIncompatibleCount} incompatible reference(s) (Kling Long Image requires valid JPG/PNG) and trimmed ${droppedExcessCount} excess reference(s) to fit the ${maxRefs}-image limit`;
  }
  if (droppedIncompatibleCount > 0) {
    return isZh
      ? `已移除 ${droppedIncompatibleCount} 张不兼容参考图（Kling 长图仅支持可校验尺寸的 JPG/PNG，边长 ≥300px，比例 2:5–5:2）`
      : `Removed ${droppedIncompatibleCount} reference(s) without verified JPG/PNG metadata compatible with Kling Long Image`;
  }
  if (droppedExcessCount > 0) {
    if (maxRefs === 0) {
      return isZh
        ? `${modelShortName} 不支持参考图，已移除 ${droppedExcessCount} 张参考图`
        : `${modelShortName} does not support reference images — removed ${droppedExcessCount} image(s)`;
    }
    return isZh
      ? `已按 ${modelShortName} 上限保留前 ${maxRefs} 张参考图，已裁剪 ${droppedExcessCount} 张超量图片`
      : `Kept the first ${maxRefs} reference image(s) for ${modelShortName} and trimmed ${droppedExcessCount} excess image(s)`;
  }
  return null;
}

export function reconcileVideoClipsForModel<
  T extends { id: string; durationSeconds: number; probing?: boolean },
>(
  clips: readonly T[],
  model: StudioVideoModelSpec,
  mediaKind: "video" | "audio",
): { kept: T[]; dropped: T[] } {
  const maxCount = mediaKind === "video" ? model.maxReferenceVideos : model.maxReferenceAudios;
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const clip of clips) {
    if (kept.length >= maxCount) {
      dropped.push(clip);
    } else if (clip.probing) {
      kept.push(clip);
    } else {
      const resolvedKept = kept.filter((entry) => !entry.probing);
      if (clipsFitStudioModelBudget([...resolvedKept, clip], model, mediaKind).ok) {
        kept.push(clip);
      } else {
        dropped.push(clip);
      }
    }
  }
  return { kept, dropped };
}

export function computeActiveComposerUploading(state: ActiveComposerMediaStatusInput): boolean {
  if (state.kind === "image") {
    return state.imageReferenceImages.some((item) => item.uploading);
  }
  if (isStudioVideoFramesModeActive(state.videoModel, state.videoComposerMode)) {
    return Boolean(
      (state.videoModel.supportsFirstFrame && state.startFrame?.uploading) ||
        (state.videoModel.supportsStartEndFrames && state.endFrame?.uploading),
    );
  }
  return (
    state.videoReferenceImages.some((item) => item.uploading) ||
    state.referenceVideos.some((item) => item.uploading) ||
    state.referenceAudios.some((item) => item.uploading)
  );
}

export function computeActiveComposerFailedMedia(state: ActiveComposerMediaStatusInput): boolean {
  if (state.kind === "image") {
    return state.imageReferenceImages.some((item) => Boolean(item.failed));
  }
  if (isStudioVideoFramesModeActive(state.videoModel, state.videoComposerMode)) {
    return Boolean(
      (state.videoModel.supportsFirstFrame && state.startFrame?.failed) ||
        (state.videoModel.supportsStartEndFrames && state.endFrame?.failed),
    );
  }
  return (
    state.videoReferenceImages.some((item) => Boolean(item.failed)) ||
    state.referenceVideos.some((item) => Boolean(item.failed)) ||
    state.referenceAudios.some((item) => Boolean(item.failed))
  );
}

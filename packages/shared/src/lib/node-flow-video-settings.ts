import { resolveVideoAspectRatiosForMode, resolveVideoDuration } from "../config/model-registry";
import { getVideoModelConfig, isAvailableVideoModel } from "../config/models";
import { getCatalogVideoModel } from "../config/video-model-catalog";
import type { GenerateVideo, VideoAspectRatio, VideoResolution } from "../schemas/ai-image";
import type { VideoModel } from "../schemas/generation-model";
import { mediaReferenceSchema } from "../schemas/media-reference";
import {
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowVideoDraft,
  nodeFlowVideoDraftSchema,
} from "../schemas/node-flow";
import { isCatalogVideoModelId } from "../schemas/video-model-catalog";
import {
  HAPPYWAN_MAX_REFERENCE_TOTAL_SECONDS,
  HAPPYWAN_MIN_REFERENCE_CLIP_SECONDS,
} from "./happywan";
import { MAGI_2_MODEL_ID, magi2AspectRatios } from "./magi-2";
import { MUSE_VIDEO_2_MODEL_ID } from "./muse-video-2";
import { countVideoReferenceImages, quoteVideoMicroUsd } from "./quote";

export const DEFAULT_NODE_FLOW_VIDEO_SETTINGS: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "first-frame",
  duration: 4,
  aspectRatio: "16:9",
};

function defaultVideoResolutionFor(
  modelId: VideoModel,
  supportedResolutions: readonly VideoResolution[] | undefined,
): VideoResolution | undefined {
  if (!supportedResolutions?.length) return undefined;
  if (isCatalogVideoModelId(modelId)) {
    const preferred = getCatalogVideoModel(modelId)?.defaultResolution;
    if (preferred && supportedResolutions.includes(preferred)) return preferred;
  }
  return supportedResolutions.includes("720p") ? "720p" : supportedResolutions[0];
}

export function getNodeFlowVideoDraftSettings(node: Pick<NodeFlowNode, "draft">, imageCount = 1) {
  const settings = { ...(node.draft.video ?? DEFAULT_NODE_FLOW_VIDEO_SETTINGS) };
  if (!node.draft.video && imageCount === 0) settings.mode = "text";
  const model = getVideoModelConfig(settings.model);
  const resolutions = model?.supportedResolutions;
  if (settings.resolution === undefined && resolutions?.length)
    settings.resolution = defaultVideoResolutionFor(settings.model, resolutions);
  if (settings.audio === undefined && model?.supportsAudio) settings.audio = true;
  return settings;
}

function nodeFlowAspectRatios(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
): readonly VideoAspectRatio[] {
  if (modelId !== MAGI_2_MODEL_ID)
    return resolveVideoAspectRatiosForMode(
      getVideoModelConfig(modelId),
      mode === "reference" || mode === "text" ? mode : "image",
    );
  if (mode === "reference" || mode === "text") return magi2AspectRatios(mode);
  return magi2AspectRatios("image");
}

function clampNodeFlowAspectRatio(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
  aspectRatio: VideoAspectRatio | undefined,
): VideoAspectRatio {
  if (!isAvailableVideoModel(modelId)) return aspectRatio ?? "16:9";
  const allowed = nodeFlowAspectRatios(modelId, mode);
  if (aspectRatio && allowed.includes(aspectRatio)) return aspectRatio;
  return allowed.includes("16:9") ? "16:9" : allowed[0];
}

export function getNodeFlowVideoAspectRatios(
  modelId: VideoModel,
  mode: NodeFlowVideoDraft["mode"],
): readonly VideoAspectRatio[] {
  if (!isAvailableVideoModel(modelId)) {
    const supported = getVideoModelConfig(modelId)?.supportedAspectRatios;
    return supported?.length ? supported : ["16:9"];
  }
  return nodeFlowAspectRatios(modelId, mode);
}

export function getNodeFlowVideoModes(modelId: VideoModel): NodeFlowVideoDraft["mode"][] {
  const model = getVideoModelConfig(modelId);
  const modes: NodeFlowVideoDraft["mode"][] = ["text"];
  if (model.maxReferenceImages === 0) return modes;
  modes.push("first-frame");
  if (model.supportsStartEndFrames) modes.push("start-end");
  if ((model.maxReferenceImages ?? 1) > 1) modes.push("reference");
  return modes;
}

export function clampNodeFlowVideoSettings(
  modelId: VideoModel,
  wish: Partial<NodeFlowVideoDraft>,
): NodeFlowVideoDraft {
  const model = getVideoModelConfig(modelId);
  const modes = getNodeFlowVideoModes(modelId);
  const mode =
    wish.mode && modes.includes(wish.mode)
      ? wish.mode
      : (modes.find((item) => item === "first-frame") ?? "text");
  let resolution = defaultVideoResolutionFor(modelId, model.supportedResolutions);
  if (wish.resolution && model.supportedResolutions?.includes(wish.resolution))
    resolution = wish.resolution;
  const duration = model.supportedDurations.length
    ? resolveVideoDuration(model, wish.duration)
    : (wish.duration ?? DEFAULT_NODE_FLOW_VIDEO_SETTINGS.duration);
  return {
    model: modelId,
    mode,
    duration,
    aspectRatio: clampNodeFlowAspectRatio(modelId, mode, wish.aspectRatio),
    ...(resolution && { resolution }),

    ...(model.supportsAudio && { audio: wish.audio ?? true }),
  };
}

export type NodeFlowVideoSettingKey = "mode" | "aspectRatio" | "resolution" | "duration" | "audio";

export interface NodeFlowVideoSettingChange {
  setting: NodeFlowVideoSettingKey;
  from: string;
  to: string | null;
}

export interface NodeFlowVideoModelSwitch {
  settings: NodeFlowVideoDraft;
  changes: NodeFlowVideoSettingChange[];
}

function inputModeFor(
  modes: readonly NodeFlowVideoDraft["mode"][],
  inputs: { images: number; clips: number },
): NodeFlowVideoDraft["mode"] {
  if (inputs.clips > 0 && modes.includes("reference")) return "reference";
  if (inputs.images === 1 && modes.includes("first-frame")) return "first-frame";
  if (inputs.images === 2 && modes.includes("start-end")) return "start-end";
  if (inputs.images > 0 && modes.includes("reference")) return "reference";
  if (inputs.images > 0 && modes.includes("first-frame")) return "first-frame";
  return "text";
}

function nearestDuration(supported: readonly number[], wish: number): number {
  let best = supported[0]!;
  for (const value of supported) {
    if (Math.abs(value - wish) < Math.abs(best - wish)) best = value;
  }
  return best;
}

export function switchNodeFlowVideoModel(
  current: NodeFlowVideoDraft,
  modelId: VideoModel,
  inputs: { images: number; clips: number },
): NodeFlowVideoModelSwitch {
  const model = getVideoModelConfig(modelId);
  const previous = getVideoModelConfig(current.model);
  const modes = getNodeFlowVideoModes(modelId);
  const hasInputs = inputs.images + inputs.clips > 0;

  const keepMode =
    modes.includes(current.mode) &&
    !(current.mode === "text" && hasInputs) &&
    !(current.mode === "first-frame" && inputs.images > 1) &&
    !(current.mode === "start-end" && inputs.images > 2) &&
    !(inputs.clips && current.mode !== "reference");
  const mode = keepMode ? current.mode : inputModeFor(modes, inputs);
  const aspectRatio = clampNodeFlowAspectRatio(modelId, mode, current.aspectRatio);
  const duration = model.supportedDurations.length
    ? model.supportedDurations.includes(current.duration)
      ? current.duration
      : nearestDuration(model.supportedDurations, current.duration)
    : current.duration;
  let resolution = defaultVideoResolutionFor(modelId, model.supportedResolutions);
  if (current.resolution && model.supportedResolutions?.includes(current.resolution))
    resolution = current.resolution;
  const audioOn = current.audio ?? previous.supportsAudio === true;
  const settings: NodeFlowVideoDraft = {
    model: modelId,
    mode,
    duration,
    aspectRatio,
    ...(resolution && { resolution }),
    ...(model.supportsAudio && { audio: current.audio ?? true }),
  };

  const changes: NodeFlowVideoSettingChange[] = [];

  if (mode !== current.mode && !(current.mode === "text" && hasInputs))
    changes.push({ setting: "mode", from: current.mode, to: mode });
  if (aspectRatio !== current.aspectRatio)
    changes.push({ setting: "aspectRatio", from: current.aspectRatio, to: aspectRatio });
  if (duration !== current.duration)
    changes.push({ setting: "duration", from: String(current.duration), to: String(duration) });
  if (current.resolution && resolution !== current.resolution)
    changes.push({ setting: "resolution", from: current.resolution, to: resolution ?? null });
  if (audioOn && !model.supportsAudio) changes.push({ setting: "audio", from: "on", to: null });
  return { settings, changes };
}

export function resolveNodeFlowVideoSettings(
  node: Pick<NodeFlowNode, "draft">,
  imageCount?: number,
): NodeFlowVideoDraft {
  const parsed = nodeFlowVideoDraftSchema.safeParse(
    getNodeFlowVideoDraftSettings(node, imageCount),
  );
  if (!parsed.success) throw new Error("invalidVideoParameters");
  const settings = parsed.data;
  if (getVideoModelConfig(settings.model)?.retired) throw new Error("modelRetired");
  if (!isAvailableVideoModel(settings.model)) throw new Error("invalidVideoParameters");
  const model = getVideoModelConfig(settings.model);
  if (
    !getNodeFlowVideoModes(settings.model).includes(settings.mode) ||
    !model.supportedDurations.includes(settings.duration) ||
    !nodeFlowAspectRatios(settings.model, settings.mode).includes(settings.aspectRatio) ||
    (settings.resolution && !model.supportedResolutions?.includes(settings.resolution))
  )
    throw new Error("invalidVideoParameters");
  const { audio, ...parameters } = settings;
  if (!model.supportsAudio) return parameters;
  return { ...parameters, audio: audio ?? true };
}

export function effectiveNodeFlowVideoDraft(
  node: Pick<NodeFlowNode, "draft">,
  imageCount: number,
  {
    hasClips = false,
    hasAssets = false,
    edgesChanged = false,
    previousImages,
    previousClips,
  }: {
    hasClips?: boolean;
    hasAssets?: boolean;
    edgesChanged?: boolean;
    previousImages?: number;
    previousClips?: number;
  } = {},
): NodeFlowVideoDraft {
  const current = getNodeFlowVideoDraftSettings(node, imageCount);
  if (!edgesChanged && !hasAssets && !hasClips) return current;
  const modes = getNodeFlowVideoModes(current.model);
  let mode = current.mode;
  if (hasClips && modes.includes("reference")) {
    mode = "reference";
  } else if (edgesChanged && !hasClips) {
    if (imageCount === 0) {
      mode = "text";
    } else if (
      (previousClips ?? 0) > 0 ||
      (previousImages !== undefined && imageCount < previousImages)
    ) {
      if (imageCount === 1 && modes.includes("first-frame")) mode = "first-frame";
      else if (imageCount === 2 && modes.includes("start-end")) mode = "start-end";
      else if (imageCount > 1 && modes.includes("reference")) mode = "reference";
    } else if (mode !== "reference") {
      if (imageCount === 2 && modes.includes("start-end")) mode = "start-end";
      else if (imageCount > 1 && modes.includes("reference")) mode = "reference";
      else if (mode === "text" && modes.includes("first-frame")) mode = "first-frame";
    }
  } else if (imageCount === 0) {
    mode = "text";
  } else if (mode !== "reference") {
    if (imageCount === 2 && modes.includes("start-end")) mode = "start-end";
    else if (imageCount > 1 && modes.includes("reference")) mode = "reference";
    else if (mode === "text" && modes.includes("first-frame")) mode = "first-frame";
  }
  const aspectRatio = clampNodeFlowAspectRatio(current.model, mode, current.aspectRatio);
  return mode === current.mode && aspectRatio === current.aspectRatio
    ? current
    : {
        ...current,
        mode,
        aspectRatio,
      };
}

function isSameVideoDraft(a: NodeFlowVideoDraft, b: NodeFlowVideoDraft | undefined): boolean {
  return (
    b !== undefined &&
    a.model === b.model &&
    a.mode === b.mode &&
    a.duration === b.duration &&
    a.aspectRatio === b.aspectRatio &&
    a.resolution === b.resolution &&
    a.audio === b.audio
  );
}

export function syncNodeFlowVideoEdges(
  previous: NodeFlowDocument,
  next: NodeFlowDocument,
): NodeFlowDocument {
  if (previous.edges === next.edges) return next;
  const counts = (doc: NodeFlowDocument) => {
    const types = new Map(doc.nodes.map((node) => [node.id, node.type]));
    const result = new Map<string, { images: number; videos: number; audios: number }>();
    for (const edge of doc.edges) {
      if (types.get(edge.target) !== "video") continue;
      const type = types.get(edge.source);
      if (type !== "image" && type !== "video" && type !== "audio") continue;
      const count = result.get(edge.target) ?? { images: 0, videos: 0, audios: 0 };
      if (type === "image") count.images++;
      else if (type === "video") count.videos++;
      else count.audios++;
      result.set(edge.target, count);
    }
    return result;
  };
  const before = counts(previous);
  const after = counts(next);
  const nodes = next.nodes.map((node) => {
    if (node.type !== "video") return node;
    const old = before.get(node.id);
    const count = after.get(node.id);
    if (
      old?.images === count?.images &&
      old?.videos === count?.videos &&
      old?.audios === count?.audios
    )
      return node;
    let candidate = node;
    if ((count?.videos ?? 0) > (old?.videos ?? 0) || (count?.audios ?? 0) > (old?.audios ?? 0)) {
      const current = getNodeFlowVideoDraftSettings(node, count?.images ?? 0);
      const modelConfig = getVideoModelConfig(current.model);
      if (
        isAvailableVideoModel(current.model) &&
        !isCatalogVideoModelId(current.model) &&
        (((count?.videos ?? 0) > 0 && (modelConfig.maxReferenceVideos ?? 0) === 0) ||
          ((count?.audios ?? 0) > 0 && (modelConfig.maxReferenceAudios ?? 0) === 0))
      ) {
        const switched = clampNodeFlowVideoSettings("happywan", {
          ...current,
          mode: "reference",
        });
        candidate = { ...node, draft: { ...node.draft, video: switched } };
      }
    }
    const video = effectiveNodeFlowVideoDraft(candidate, count?.images ?? 0, {
      edgesChanged: true,
      hasClips: (count?.videos ?? 0) + (count?.audios ?? 0) > 0,
      previousImages: old?.images ?? 0,
      previousClips: (old?.videos ?? 0) + (old?.audios ?? 0),
    });
    if (isSameVideoDraft(video, node.draft.video)) return node;
    return { ...node, draft: { ...node.draft, video } };
  });
  return nodes.some((node, i) => node !== next.nodes[i]) ? { ...next, nodes } : next;
}

export function validateNodeFlowVideoInputCount(
  settings: NodeFlowVideoDraft,
  inputCount: number,
  options: { videoCount?: number; audioCount?: number } = {},
): void {
  if (getVideoModelConfig(settings.model)?.retired) throw new Error("modelRetired");
  if (!isAvailableVideoModel(settings.model)) throw new Error("invalidVideoParameters");
  const model = getVideoModelConfig(settings.model);
  const videoCount = options.videoCount ?? 0;
  const audioCount = options.audioCount ?? 0;
  if (videoCount + audioCount > 0 && settings.mode !== "reference")
    throw new Error("videoUnsupportedMediaRef");
  if (settings.mode === "text" && inputCount > 0) throw new Error("videoTextHasInputs");
  if (settings.mode === "first-frame" && inputCount !== 1)
    throw new Error(inputCount === 0 ? "missingVideoInput" : "videoTooManyFrames");
  if (settings.mode === "start-end" && (inputCount < 1 || inputCount > 2))
    throw new Error(inputCount < 1 ? "missingVideoInput" : "videoTooManyFrames");
  if (settings.mode !== "reference") return;
  const muse = settings.model === MUSE_VIDEO_2_MODEL_ID;
  if (inputCount + videoCount + audioCount < 1 || inputCount > (model.maxReferenceImages ?? 1))
    throw new Error(muse ? "museReferenceLimit" : "videoReferenceLimit");
  if (videoCount > (model.maxReferenceVideos ?? 0) || audioCount > (model.maxReferenceAudios ?? 0))
    throw new Error(muse ? "museReferenceLimit" : "videoUnsupportedMediaRef");
}

export function validateNodeFlowVideoClipDurations(
  modelId: VideoModel,
  videoDurations: readonly (number | undefined)[],
  audioDurations: readonly (number | undefined)[],
): { videoSeconds: number[]; audioSeconds: number[] } {
  if (!isAvailableVideoModel(modelId)) throw new Error("invalidVideoParameters");
  const muse = modelId === MUSE_VIDEO_2_MODEL_ID;
  const config = getVideoModelConfig(modelId);
  const min = config.minReferenceClipSeconds ?? HAPPYWAN_MIN_REFERENCE_CLIP_SECONDS;
  const max = config.maxReferenceTotalSeconds ?? HAPPYWAN_MAX_REFERENCE_TOTAL_SECONDS;
  const check = (durations: readonly (number | undefined)[]) => {
    let total = 0;
    return durations.map((seconds) => {
      if (!seconds || !Number.isFinite(seconds) || seconds < min || total + seconds > max)
        throw new Error(muse ? "museInvalidVideoDuration" : "videoInvalidClipDuration");
      total += seconds;
      return seconds;
    });
  };
  const videoSeconds = check(videoDurations);
  if (!muse) return { videoSeconds, audioSeconds: check(audioDurations) };
  const knownDurations = audioDurations.filter(
    (duration): duration is number =>
      duration !== undefined && Number.isFinite(duration) && duration > 0,
  );
  return {
    videoSeconds,
    audioSeconds: knownDurations.length === audioDurations.length ? knownDurations : [],
  };
}

export function resolveNodeFlowVideoGeneration(
  node: Pick<NodeFlowNode, "draft">,
  orderedInputs: readonly NodeFlowRunRecord["inputs"][number][],
  options: { assetReferenceUrls?: readonly string[] } = {},
): { input: Omit<GenerateVideo, "projectId" | "prompt" | "moodboardId"> } {
  const imageInputs = orderedInputs.filter(
    (input) => !input.mediaType || input.mediaType === "image",
  );
  const videoInputs = orderedInputs.filter((input) => input.mediaType === "video");
  const audioInputs = orderedInputs.filter((input) => input.mediaType === "audio");
  const rawImageUrls = [...imageInputs.map((input) => input.media.url)];
  const seenImages = new Set(rawImageUrls);
  for (const url of options.assetReferenceUrls ?? []) {
    if (!seenImages.has(url)) {
      seenImages.add(url);
      rawImageUrls.push(url);
    }
  }
  const video = effectiveNodeFlowVideoDraft(node, rawImageUrls.length, {
    hasAssets: rawImageUrls.length > imageInputs.length,
    hasClips: videoInputs.length + audioInputs.length > 0,
  });
  const settings = resolveNodeFlowVideoSettings({ draft: { ...node.draft, video } });
  const allMediaUrls = orderedInputs.map((input) => input.media.url);
  if (
    allMediaUrls.some((url) => !mediaReferenceSchema.safeParse(url).success) ||
    rawImageUrls.some((url) => !mediaReferenceSchema.safeParse(url).success)
  ) {
    throw new Error("missingReference");
  }
  validateNodeFlowVideoInputCount(settings, rawImageUrls.length, {
    videoCount: videoInputs.length,
    audioCount: audioInputs.length,
  });
  const model = getVideoModelConfig(settings.model);
  const { mode, audio, ...parameters } = settings;
  const input: Omit<GenerateVideo, "projectId" | "prompt" | "moodboardId"> = {
    ...parameters,
    ...(model.supportsAudio && { audio: audio ?? true }),
  };
  if (mode === "first-frame")
    Object.assign(input, { videoInputMode: mode, startImage: rawImageUrls[0] });
  if (mode === "start-end")
    Object.assign(
      input,
      rawImageUrls.length === 2
        ? { videoInputMode: mode, startImage: rawImageUrls[0], endImage: rawImageUrls[1] }
        : { videoInputMode: "first-frame" as const, startImage: rawImageUrls[0] },
    );
  if (mode === "reference")
    Object.assign(input, { videoInputMode: mode, referenceImages: rawImageUrls });
  const { videoSeconds, audioSeconds } = validateNodeFlowVideoClipDurations(
    settings.model,
    videoInputs.map((item) => item.media.duration),
    audioInputs.map((item) => item.media.duration),
  );
  if (videoInputs.length) {
    input.referenceVideos = videoInputs.map((item) => item.media.url);
    input.referenceVideoSeconds = videoSeconds;
  }
  if (audioInputs.length) {
    input.referenceAudios = audioInputs.map((item) => item.media.url);
    if (audioSeconds.length) input.referenceAudioSeconds = audioSeconds;
  }
  return { input };
}

export function quoteNodeFlowVideo(
  input: Pick<
    GenerateVideo,
    | "model"
    | "duration"
    | "resolution"
    | "referenceVideoSeconds"
    | "referenceImages"
    | "startImage"
    | "endImage"
  > & { referenceAssets?: readonly unknown[] },
) {
  return quoteVideoMicroUsd({
    ...input,
    modelId: input.model,
    referenceImageCount: countVideoReferenceImages(input),
  }).microUsd;
}

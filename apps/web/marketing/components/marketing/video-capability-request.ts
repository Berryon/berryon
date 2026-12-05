import {
  type PublicVideoInputTab,
  resolvePublicVideoInputTabs,
  resolvePublicVideoMaxReferenceImages,
  resolveVideoAspectRatiosForMode,
  resolveVideoDuration,
  VIDEO_MODEL_REGISTRY,
  type VideoAspectRatio,
  type VideoInputMode,
  type VideoModel,
  type VideoResolution,
} from "@repo/shared";

export type VideoClipRef = { seconds: number; url: string };

export type CapabilityVideoRequest = {
  aspectRatio: VideoAspectRatio;
  duration: number;
  endImage?: string;
  generateAudio?: boolean;
  model: VideoModel;
  prompt: string;
  referenceAudios?: string[];
  referenceAudioSeconds?: number[];
  referenceImages?: string[];
  referenceVideos?: string[];
  referenceVideoSeconds?: number[];
  resolution?: VideoResolution;
  startImage?: string;
  videoInputMode?: VideoInputMode;
};

export type VideoCapabilityState = {
  aspectRatio: VideoAspectRatio;
  audios: readonly VideoClipRef[];
  duration: number;
  firstFrameUrl: string | null;
  generateAudio?: boolean;
  images: readonly string[];
  lastFrameUrl: string | null;
  mode: PublicVideoInputTab;
  model: VideoModel;
  prompt: string;
  resolution?: VideoResolution;
  uploading: boolean;
  videos: readonly VideoClipRef[];
};

export type VideoCapabilityBlock =
  | "aspect"
  | "audios"
  | "clip-length"
  | "duration"
  | "first-frame"
  | "images"
  | "prompt"
  | "prompt-length"
  | "reference"
  | "uploading"
  | "videos"
  | null;

/**
 * Pure capability-driven validation for any video model in VIDEO_MODEL_REGISTRY.
 * Replaces per-model hardcoded submit guards.
 */
export function resolveVideoCapabilitySubmitBlock(
  state: VideoCapabilityState,
): VideoCapabilityBlock {
  if (state.uploading) return "uploading";
  const config = VIDEO_MODEL_REGISTRY[state.model];
  const prompt = state.prompt.trim();
  if (!prompt) return "prompt";
  if (prompt.length > (config.promptMaxLength ?? 6000)) return "prompt-length";
  if (!config.supportedDurations.includes(state.duration)) return "duration";
  const validRatios = resolveVideoAspectRatiosForMode(config, state.mode);
  if (!validRatios.includes(state.aspectRatio)) return "aspect";

  if (state.mode === "image") {
    if (!config.supportsStartEndFrames || !state.firstFrameUrl) return "first-frame";
    return null;
  }

  if (state.mode === "reference") {
    const maxImages = resolvePublicVideoMaxReferenceImages(config);
    const maxVideos = config.maxReferenceVideos ?? 0;
    const maxAudios = config.maxReferenceAudios ?? 0;
    const activeImages = maxImages > 0 ? state.images : [];
    const activeVideos = maxVideos > 0 ? state.videos : [];
    const activeAudios = maxAudios > 0 ? state.audios : [];
    if (activeImages.length + activeVideos.length + activeAudios.length < 1) return "reference";
    if (activeImages.length > maxImages) return "images";
    if (activeVideos.length > maxVideos) return "videos";
    if (activeAudios.length > maxAudios) return "audios";
    if (!clipsFitModelBudget(activeVideos, config) || !clipsFitModelBudget(activeAudios, config)) {
      return "clip-length";
    }
  }
  return null;
}

function clipsFitModelBudget(
  clips: readonly VideoClipRef[],
  config: (typeof VIDEO_MODEL_REGISTRY)[VideoModel],
): boolean {
  if (clips.length === 0) return true;
  const minSeconds = config.minReferenceClipSeconds ?? 2;
  const maxSeconds = config.maxReferenceClipSeconds ?? 30;
  const maxTotal = config.maxReferenceTotalSeconds ?? 30;
  if (clips.some((clip) => clip.seconds < minSeconds || clip.seconds > maxSeconds)) return false;
  return clips.reduce((total, clip) => total + clip.seconds, 0) <= maxTotal;
}

/**
 * Pure capability-driven request builder for any video model and input mode.
 */
export function buildCapabilityVideoRequest(state: VideoCapabilityState): CapabilityVideoRequest {
  const config = VIDEO_MODEL_REGISTRY[state.model];
  const resolution = config.supportedResolutions?.length
    ? (state.resolution ?? config.supportedResolutions[0])
    : undefined;
  const shared = {
    aspectRatio: state.aspectRatio,
    duration: state.duration || resolveVideoDuration(config),
    model: state.model,
    prompt: state.prompt.trim(),
    ...(resolution ? { resolution } : {}),
    ...(state.generateAudio === undefined ? {} : { generateAudio: state.generateAudio }),
  };

  if (state.mode === "image" && config.supportsStartEndFrames && state.firstFrameUrl) {
    return {
      ...shared,
      startImage: state.firstFrameUrl,
      videoInputMode: state.lastFrameUrl ? ("start-end" as const) : ("first-frame" as const),
      ...(state.lastFrameUrl ? { endImage: state.lastFrameUrl } : {}),
    };
  }

  if (state.mode === "reference") {
    const maxImages = resolvePublicVideoMaxReferenceImages(config);
    const maxVideos = config.maxReferenceVideos ?? 0;
    const maxAudios = config.maxReferenceAudios ?? 0;
    const images = maxImages > 0 ? state.images.slice(0, maxImages) : [];
    const videos = maxVideos > 0 ? state.videos.slice(0, maxVideos) : [];
    const audios = maxAudios > 0 ? state.audios.slice(0, maxAudios) : [];
    if (images.length || videos.length || audios.length) {
      return {
        ...shared,
        videoInputMode: "reference" as const,
        ...(images.length ? { referenceImages: [...images] } : {}),
        ...(videos.length
          ? {
              referenceVideos: videos.map((clip) => clip.url),
              referenceVideoSeconds: videos.map((clip) => clip.seconds),
            }
          : {}),
        ...(audios.length
          ? {
              referenceAudios: audios.map((clip) => clip.url),
              referenceAudioSeconds: audios.map((clip) => clip.seconds),
            }
          : {}),
      };
    }
  }

  return shared;
}

/**
 * Clamps or preserves current mode, duration, aspect ratio, and resolution when switching
 * models in the shared Model Selector.
 */
export function clampVideoSelectionForModel(
  nextModel: VideoModel,
  current: {
    aspectRatio: VideoAspectRatio;
    duration: number;
    mode: PublicVideoInputTab;
    resolution?: VideoResolution;
  },
): {
  aspectRatio: VideoAspectRatio;
  duration: number;
  mode: PublicVideoInputTab;
  resolution?: VideoResolution;
} {
  const next = VIDEO_MODEL_REGISTRY[nextModel];
  const supportedModes = resolvePublicVideoInputTabs(next);
  const mode: PublicVideoInputTab = supportedModes.includes(current.mode) ? current.mode : "text";
  const duration = next.supportedDurations.includes(current.duration)
    ? current.duration
    : resolveVideoDuration(next);
  const validRatios = resolveVideoAspectRatiosForMode(next, mode);
  let aspectRatio = validRatios[0];
  if (validRatios.includes(current.aspectRatio)) {
    aspectRatio = current.aspectRatio;
  } else if (validRatios.includes("16:9")) {
    aspectRatio = "16:9";
  }
  const resolution = resolveNextResolution(next.supportedResolutions, current.resolution);
  return { aspectRatio, duration, mode, resolution };
}

function resolveNextResolution(
  supported: readonly VideoResolution[] | undefined,
  current: VideoResolution | undefined,
): VideoResolution | undefined {
  if (!supported?.length) return undefined;
  if (current && supported.includes(current)) return current;
  return supported.includes("720p") ? "720p" : supported[0];
}

export function readClipSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement(file.type.startsWith("audio/") ? "audio" : "video");
    element.preload = "metadata";
    element.onloadedmetadata = () => {
      const seconds = element.duration;
      URL.revokeObjectURL(url);
      resolve(Math.round(seconds * 100) / 100);
    };
    element.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the clip duration"));
    };
    element.src = url;
  });
}

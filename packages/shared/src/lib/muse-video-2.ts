export const MUSE_VIDEO_2_MODEL_ID = "muse-video-2";
export const MUSE_VIDEO_2_FAST_MODEL_ID = "muse-video-2-fast";
export const MUSE_VIDEO_2_APIMART_MODEL = "muse-video-2-ext";
export const MUSE_VIDEO_2_DELIVERY_MS = 20 * 60 * 1000;

export const MUSE_VIDEO_2_ENDPOINTS = {
  text: "meta/muse-video-2/text-to-video",
  image: "meta/muse-video-2/image-to-video",
  reference: "meta/muse-video-2/reference-to-video",
  video: "meta/muse-video-2/video-to-video",
} as const;
export function isMuseVideo2Model(
  modelId: string | undefined,
): modelId is typeof MUSE_VIDEO_2_MODEL_ID | typeof MUSE_VIDEO_2_FAST_MODEL_ID {
  return modelId === MUSE_VIDEO_2_MODEL_ID || modelId === MUSE_VIDEO_2_FAST_MODEL_ID;
}
export type MuseVideo2Mode = keyof typeof MUSE_VIDEO_2_ENDPOINTS;

export const MUSE_VIDEO_2_ASPECT_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const;
export const MUSE_VIDEO_2_DEFAULT_DURATION = 5;
export const MUSE_VIDEO_2_DURATIONS = Array.from({ length: 27 }, (_, i) => i + 4);
export const MUSE_VIDEO_2_RESOLUTION = "720p";
export const MUSE_VIDEO_2_PROMPT_MAX_LENGTH = 20_000;
export const MUSE_VIDEO_2_MAX_REFERENCE_IMAGES = 20;
export const MUSE_VIDEO_2_MAX_REFERENCE_VIDEOS = 5;
export const MUSE_VIDEO_2_MAX_REFERENCE_AUDIOS = 5;
export const MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS = 4;
export const MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS = 30;

export class MuseVideo2RequestError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = "MuseVideo2RequestError";
    this.field = field;
  }
}

export type MuseVideo2GenerationInput = {
  model?: string;
  prompt?: string;
  duration?: number;
  aspectRatio?: string;
  resolution?: string;
  videoInputMode?: string;
  referenceImages?: readonly string[];
  referenceVideos?: readonly string[];
  referenceAudios?: readonly string[];
  referenceVideoSeconds?: readonly number[];
  referenceAudioSeconds?: readonly number[];
  referenceAssets?: readonly string[];
  startImage?: string;
  endImage?: string;
  audio?: boolean;
  generateAudio?: boolean;
};

function reject(field: string, message: string): never {
  throw new MuseVideo2RequestError(field, message);
}

export function assertMuseVideo2Generation(request: MuseVideo2GenerationInput): MuseVideo2Mode {
  const prompt = request.prompt?.trim();
  if (request.model !== undefined && !isMuseVideo2Model(request.model))
    reject("model", "Expected Muse Video 2");
  if (!prompt || prompt.length > MUSE_VIDEO_2_PROMPT_MAX_LENGTH)
    reject("prompt", "Muse Video 2 requires a prompt of 1 to 20,000 characters");
  if (!MUSE_VIDEO_2_DURATIONS.includes(request.duration ?? MUSE_VIDEO_2_DEFAULT_DURATION))
    reject("duration", "Duration must be a whole number of seconds from 4 to 30");
  if (request.resolution !== undefined && request.resolution !== MUSE_VIDEO_2_RESOLUTION)
    reject("resolution", "Muse Video 2 requires 720p");
  if (
    request.aspectRatio !== undefined &&
    !MUSE_VIDEO_2_ASPECT_RATIOS.some((r) => r === request.aspectRatio)
  )
    reject("aspectRatio", "Unsupported Muse Video 2 aspect ratio");
  for (const field of ["generateAudio", "audio"] as const)
    if (request[field] !== undefined) reject(field, "Muse Video 2 does not have an audio toggle");
  if (request.referenceAssets?.length)
    reject("referenceAssets", "Muse Video 2 cannot use private avatar assets");
  const mode = request.videoInputMode;
  if (mode !== undefined && mode !== "first-frame" && mode !== "reference")
    reject("videoInputMode", "Use first-frame or reference mode for Muse Video 2");
  if (request.endImage !== undefined) reject("endImage", "Muse Video 2 accepts only a first frame");

  const images = request.referenceImages?.length ?? 0;
  const videos = request.referenceVideos?.length ?? 0;
  const audios = request.referenceAudios?.length ?? 0;
  if (images > MUSE_VIDEO_2_MAX_REFERENCE_IMAGES)
    reject("referenceImages", "Muse Video 2 accepts up to 20 reference images");
  if (videos > MUSE_VIDEO_2_MAX_REFERENCE_VIDEOS)
    reject("referenceVideos", "Muse Video 2 accepts up to 5 video clips");
  if (audios > MUSE_VIDEO_2_MAX_REFERENCE_AUDIOS)
    reject("referenceAudios", "Muse Video 2 accepts up to 5 audio clips");
  const seconds = request.referenceVideoSeconds ?? [];
  if (
    seconds.length !== videos ||
    seconds.some((s) => !Number.isFinite(s) || s < MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS)
  )
    reject("referenceVideoSeconds", "Each video needs a duration of at least 4 seconds");
  if (seconds.reduce((sum, s) => sum + s, 0) > MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS)
    reject("referenceVideoSeconds", "Video inputs must total at most 30 seconds");
  const audioSeconds = request.referenceAudioSeconds;
  if (
    audioSeconds &&
    (audioSeconds.length !== audios || audioSeconds.some((s) => !Number.isFinite(s) || s <= 0))
  )
    reject("referenceAudioSeconds", "Provide one positive duration per audio clip");

  if (request.startImage !== undefined || mode === "first-frame") {
    if (mode === "reference" || videos || audios || images + Number(!!request.startImage) > 1)
      reject("videoInputMode", "First-frame mode accepts one image and no other media");
    return request.startImage || images ? "image" : "text";
  }
  if (videos) return "video";
  if (images || audios) return "reference";
  if (mode === "reference") reject("videoInputMode", "Reference mode requires at least one input");
  return "text";
}

export function buildMuseVideo2FalRequest(request: MuseVideo2GenerationInput) {
  const mode = assertMuseVideo2Generation(request);
  const prompt = request.prompt?.trim() ?? "";
  const imageCount = request.startImage ? 1 : (request.referenceImages?.length ?? 0);
  const input = {
    prompt: prompt.replace(/\{\{Image ([1-9]\d*)\}\}/g, (slot, index) =>
      Number(index) <= imageCount ? `@Image${index}` : slot,
    ),
    duration: request.duration ?? MUSE_VIDEO_2_DEFAULT_DURATION,
    resolution: MUSE_VIDEO_2_RESOLUTION,
    aspect_ratio: request.aspectRatio ?? "16:9",
    ...(mode === "image" && { image_url: request.startImage ?? request.referenceImages?.[0] }),
    ...(mode !== "image" &&
      request.referenceImages?.length && {
        reference_image_urls: [...request.referenceImages],
      }),
    ...(request.referenceAudios?.length && { reference_audio_urls: [...request.referenceAudios] }),
    ...(request.referenceVideos?.length && { video_urls: [...request.referenceVideos] }),
  };
  return { endpoint: MUSE_VIDEO_2_ENDPOINTS[mode], input };
}

export function buildMuseVideo2ApimartBody(request: MuseVideo2GenerationInput) {
  const mode = assertMuseVideo2Generation(request);
  const prompt = request.prompt?.trim() ?? "";
  const imageCount = request.startImage ? 1 : (request.referenceImages?.length ?? 0);
  const generation_type =
    mode === "text"
      ? ("text_to_video" as const)
      : mode === "image"
        ? ("first_frame" as const)
        : mode === "video"
          ? ("video_to_video" as const)
          : ("reference" as const);
  return {
    model: MUSE_VIDEO_2_APIMART_MODEL,
    prompt: prompt.replace(/\{\{Image ([1-9]\d*)\}\}/g, (slot, index) =>
      Number(index) <= imageCount ? `@Image${index}` : slot,
    ),
    duration: request.duration ?? MUSE_VIDEO_2_DEFAULT_DURATION,
    resolution: MUSE_VIDEO_2_RESOLUTION,
    aspect_ratio: request.aspectRatio ?? "16:9",
    generation_type,
    ...(mode === "image" && {
      first_frame_image: request.startImage ?? request.referenceImages?.[0],
    }),
    ...(mode !== "image" &&
      request.referenceImages?.length && {
        image_urls: [...request.referenceImages],
      }),
    ...(request.referenceAudios?.length && { audio_urls: [...request.referenceAudios] }),
    ...(request.referenceVideos?.length && { video_urls: [...request.referenceVideos] }),
  };
}

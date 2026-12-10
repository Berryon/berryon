/**
 * HappyWan (`happywan` / `happywan-prime`) on Berryon follows the APIMart
 * `/v1/videos/generations` contract: text-to-video, first/last frame image-to-video,
 * and omni-reference video (up to 50 images, 10 videos, 10 audio clips), 2-45s,
 * 480P/720P/1080P, and native synchronized audio toggle.
 */

import type { VideoAspectRatio, VideoInputMode, VideoResolution } from "../schemas/ai-image";

export const HAPPYWAN_MODEL_ID = "happywan" as const;
export const HAPPYWAN_PRIME_MODEL_ID = "happywan-prime" as const;
export const HAPPYWAN_MODEL_IDS = [HAPPYWAN_MODEL_ID, HAPPYWAN_PRIME_MODEL_ID] as const;

export type HappyWanModelId = (typeof HAPPYWAN_MODEL_IDS)[number];

export function isHappyWanModel(modelId: string | undefined): modelId is HappyWanModelId {
  return modelId === HAPPYWAN_MODEL_ID || modelId === HAPPYWAN_PRIME_MODEL_ID;
}

export const HAPPYWAN_DEFAULT_DURATION = 5;
export const HAPPYWAN_DEFAULT_RESOLUTION: VideoResolution = "1080p";
export const HAPPYWAN_PROMPT_MAX_LENGTH = 20_000;
export const HAPPYWAN_MAX_REFERENCE_IMAGES = 50;
export const HAPPYWAN_PUBLIC_MAX_REFERENCE_IMAGES = 10;
export const HAPPYWAN_MAX_REFERENCE_VIDEOS = 10;
export const HAPPYWAN_MAX_REFERENCE_AUDIOS = 10;
export const HAPPYWAN_MIN_REFERENCE_CLIP_SECONDS = 2;
export const HAPPYWAN_MAX_REFERENCE_CLIP_SECONDS = 45;
export const HAPPYWAN_MAX_REFERENCE_TOTAL_SECONDS = 45;
/** Matches the shared APIMart long-form video delivery budget (up to 45s 1080P). */
export const HAPPYWAN_DELIVERY_MS = 20 * 60 * 1000;
export const HAPPYWAN_DURATIONS = Array.from({ length: 44 }, (_, index) => index + 2);

export const HAPPYWAN_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export const HAPPYWAN_ASPECT_RATIOS = [
  "auto",
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
] as const;

/** APIMart public list rates (USD per second) from /api/pricing/models/all. */
export const HAPPYWAN_STANDARD_USD_PER_SECOND = {
  "480p": 0.05,
  "720p": 0.1,
  "1080p": 0.2,
} as const;

export const HAPPYWAN_PRIME_USD_PER_SECOND = {
  "480p": 0.068,
  "720p": 0.14,
  "1080p": 0.28,
} as const;

export const HAPPYWAN_PRIME_INPUT_USD_PER_SECOND = {
  "480p": 0.0408,
  "720p": 0.084,
  "1080p": 0.168,
} as const;

export type HappyWanMode = "text" | "image" | "reference";

export class HappyWanRequestError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = "HappyWanRequestError";
    this.field = field;
  }
}

export type HappyWanGenerationInput = {
  model?: string;
  prompt?: string;
  duration?: number;
  aspectRatio?: string;
  resolution?: string;
  videoInputMode?: string;
  generateAudio?: boolean;
  audio?: boolean;
  referenceImages?: readonly string[];
  referenceVideos?: readonly string[];
  referenceAudios?: readonly string[];
  referenceVideoSeconds?: readonly number[];
  referenceAudioSeconds?: readonly number[];
  startImage?: string;
  endImage?: string;
};

export type HappyWanApimartBody = {
  model: HappyWanModelId;
  prompt: string;
  duration: number;
  resolution: "480P" | "720P" | "1080P";
  aspect_ratio: string;
  audio: boolean;
  generation_type?: "frame" | "reference";
  omni_reference_task_type?: "reference";
  image_urls?: string[];
  image_with_roles?: Array<{ url: string; role: "first_frame" | "last_frame" | "reference_image" }>;
  video_urls?: string[];
  audio_urls?: string[];
};

export function happyWanCanvasMode(input: {
  videoInputMode?: VideoInputMode;
  referenceCount?: number;
}): HappyWanMode {
  if (input.videoInputMode === "reference") return "reference";
  if (input.videoInputMode === "start-end") return "image";
  if (input.videoInputMode === "first-frame" && (input.referenceCount ?? 0) > 0) return "image";
  return "text";
}

export function resolveHappyWanMode(request: HappyWanGenerationInput): HappyWanMode {
  const videos = request.referenceVideos?.length ?? 0;
  const audios = request.referenceAudios?.length ?? 0;
  const images = request.referenceImages?.length ?? 0;
  if (request.videoInputMode === "reference" || videos > 0 || audios > 0) return "reference";
  if (
    request.videoInputMode === "start-end" ||
    request.videoInputMode === "first-frame" ||
    request.startImage ||
    request.endImage
  ) {
    const framed =
      Boolean(request.startImage || request.endImage) ||
      (request.videoInputMode !== "reference" && images > 0);
    if (request.videoInputMode === "first-frame" && !framed) return "text";
    return "image";
  }
  if (images > 0) return "reference";
  return "text";
}

function isHappyWanResolution(value: string): value is "480p" | "720p" | "1080p" {
  return value === "480p" || value === "720p" || value === "1080p";
}

function assertClipDurations(
  field: "referenceVideoSeconds" | "referenceAudioSeconds",
  count: number,
  seconds: readonly number[] | undefined,
) {
  if (count === 0) {
    if (seconds?.length) {
      throw new HappyWanRequestError(field, "Clip durations require media URLs");
    }
    return;
  }
  if (!seconds || seconds.length !== count) {
    throw new HappyWanRequestError(field, "Each reference clip needs a duration in seconds");
  }
  let total = 0;
  for (const value of seconds) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < HAPPYWAN_MIN_REFERENCE_CLIP_SECONDS ||
      value > HAPPYWAN_MAX_REFERENCE_CLIP_SECONDS
    ) {
      throw new HappyWanRequestError(
        field,
        `Each reference clip must be between ${HAPPYWAN_MIN_REFERENCE_CLIP_SECONDS} and ${HAPPYWAN_MAX_REFERENCE_CLIP_SECONDS} seconds`,
      );
    }
    total += value;
  }
  if (total > HAPPYWAN_MAX_REFERENCE_TOTAL_SECONDS) {
    throw new HappyWanRequestError(
      field,
      `Reference clips of one media type must total at most ${HAPPYWAN_MAX_REFERENCE_TOTAL_SECONDS} seconds`,
    );
  }
}

export function assertHappyWanGeneration(request: HappyWanGenerationInput): HappyWanMode {
  const prompt = request.prompt?.trim() ?? "";
  if (!prompt) throw new HappyWanRequestError("prompt", "Prompt is required");
  if (prompt.length > HAPPYWAN_PROMPT_MAX_LENGTH) {
    throw new HappyWanRequestError(
      "prompt",
      `Prompt must be at most ${HAPPYWAN_PROMPT_MAX_LENGTH} characters`,
    );
  }
  if (
    request.duration !== undefined &&
    (!Number.isInteger(request.duration) ||
      request.duration < HAPPYWAN_DURATIONS[0] ||
      request.duration > HAPPYWAN_DURATIONS[HAPPYWAN_DURATIONS.length - 1])
  ) {
    throw new HappyWanRequestError(
      "duration",
      "Duration must be a whole number of seconds from 2 to 45",
    );
  }
  const resolution = request.resolution ?? HAPPYWAN_DEFAULT_RESOLUTION;
  if (!isHappyWanResolution(resolution)) {
    throw new HappyWanRequestError("resolution", "HappyWan supports 480p, 720p, or 1080p only");
  }
  if (
    request.videoInputMode !== undefined &&
    request.videoInputMode !== "first-frame" &&
    request.videoInputMode !== "start-end" &&
    request.videoInputMode !== "reference"
  ) {
    throw new HappyWanRequestError("videoInputMode", "Unsupported HappyWan input mode");
  }
  const audio = request.generateAudio ?? request.audio;
  if (audio !== undefined && typeof audio !== "boolean") {
    throw new HappyWanRequestError("audio", "Audio must be on or off");
  }

  const images = [...(request.referenceImages ?? [])];
  const videos = [...(request.referenceVideos ?? [])];
  const audios = [...(request.referenceAudios ?? [])];
  if (images.length > HAPPYWAN_MAX_REFERENCE_IMAGES) {
    throw new HappyWanRequestError(
      "referenceImages",
      `HappyWan accepts at most ${HAPPYWAN_MAX_REFERENCE_IMAGES} reference images`,
    );
  }
  if (videos.length > HAPPYWAN_MAX_REFERENCE_VIDEOS) {
    throw new HappyWanRequestError(
      "referenceVideos",
      `HappyWan accepts at most ${HAPPYWAN_MAX_REFERENCE_VIDEOS} reference videos`,
    );
  }
  if (audios.length > HAPPYWAN_MAX_REFERENCE_AUDIOS) {
    throw new HappyWanRequestError(
      "referenceAudios",
      `HappyWan accepts at most ${HAPPYWAN_MAX_REFERENCE_AUDIOS} reference audio clips`,
    );
  }
  assertClipDurations("referenceVideoSeconds", videos.length, request.referenceVideoSeconds);
  assertClipDurations("referenceAudioSeconds", audios.length, request.referenceAudioSeconds);

  const mode = resolveHappyWanMode(request);
  const ratio = request.aspectRatio ?? "auto";
  if (!(HAPPYWAN_ASPECT_RATIOS as readonly string[]).includes(ratio)) {
    throw new HappyWanRequestError("aspectRatio", "HappyWan does not support that aspect ratio");
  }

  const hasFrameInput = Boolean(request.startImage || request.endImage);
  if (hasFrameInput && images.length) {
    throw new HappyWanRequestError(
      "referenceImages",
      "Frame generation cannot include reference images",
    );
  }
  if (mode === "image") {
    const frames = request.startImage
      ? [request.startImage, ...(request.endImage ? [request.endImage] : [])]
      : request.endImage
        ? [request.endImage]
        : images;
    if (!frames.length) {
      throw new HappyWanRequestError("startImage", "Image-to-video requires a frame image");
    }
    if (request.videoInputMode === "first-frame" && frames.length !== 1) {
      throw new HappyWanRequestError("startImage", "First-frame mode accepts one image");
    }
    if (request.videoInputMode === "start-end" && frames.length !== 2) {
      throw new HappyWanRequestError("endImage", "Start/end mode requires a first and last frame");
    }
    if (frames.length > 2) {
      throw new HappyWanRequestError(
        "referenceImages",
        "Image-to-video accepts at most two frames",
      );
    }
    if (videos.length || audios.length) {
      throw new HappyWanRequestError(
        "referenceVideos",
        "Reference video or audio switches the request to reference mode",
      );
    }
  }
  if (mode === "reference" && images.length + videos.length + audios.length < 1) {
    throw new HappyWanRequestError(
      "referenceImages",
      "Reference mode requires an image, video, or audio clip",
    );
  }
  if (
    mode === "text" &&
    (images.length || videos.length || audios.length || request.startImage || request.endImage)
  ) {
    throw new HappyWanRequestError("videoInputMode", "Text-to-video cannot include media");
  }
  return mode;
}

export function buildHappyWanApimartBody(request: HappyWanGenerationInput): HappyWanApimartBody {
  const mode = assertHappyWanGeneration(request);
  const model: HappyWanModelId =
    request.model === HAPPYWAN_PRIME_MODEL_ID ? HAPPYWAN_PRIME_MODEL_ID : HAPPYWAN_MODEL_ID;
  const resolution = (request.resolution ?? HAPPYWAN_DEFAULT_RESOLUTION).toUpperCase() as
    | "480P"
    | "720P"
    | "1080P";
  const ratio = request.aspectRatio ?? "auto";
  const body: HappyWanApimartBody = {
    model,
    prompt: request.prompt?.trim() ?? "",
    duration: request.duration ?? HAPPYWAN_DEFAULT_DURATION,
    resolution,
    aspect_ratio: ratio === "auto" ? "adaptive" : ratio,
    audio: request.generateAudio ?? request.audio ?? true,
  };

  if (mode === "image") {
    if (!request.startImage && request.endImage) {
      body.image_with_roles = [{ url: request.endImage, role: "last_frame" }];
      return body;
    }
    body.generation_type = "frame";
    body.image_urls = request.startImage
      ? [request.startImage, ...(request.endImage ? [request.endImage] : [])]
      : [...(request.referenceImages ?? [])];
    return body;
  }

  if (mode === "reference") {
    body.omni_reference_task_type = "reference";
    if (request.referenceImages?.length) {
      // APIMart requires generation_type: "reference" whenever image_urls are used as references.
      body.generation_type = "reference";
      body.image_urls = [...request.referenceImages];
    }
    if (request.referenceVideos?.length) body.video_urls = [...request.referenceVideos];
    if (request.referenceAudios?.length) body.audio_urls = [...request.referenceAudios];
  }

  return body;
}

export function happyWanAspectRatios(): readonly VideoAspectRatio[] {
  return HAPPYWAN_ASPECT_RATIOS;
}

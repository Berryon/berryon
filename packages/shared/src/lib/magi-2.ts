/**
 * MAGI-2 on Berryon follows the APIMart `magi-2` contract, not every claim in the
 * Sand.ai research post. Timeline control, video editing, extension, and intermediate
 * keyframes are absent from the API and are rejected here.
 */

import type { VideoAspectRatio, VideoInputMode, VideoResolution } from "../schemas/ai-image";

export const MAGI_2_MODEL_ID = "magi-2" as const;
export const MAGI_2_PROVIDER_MODEL = "magi-2" as const;
export const MAGI_2_USD_PER_SECOND = 0.08;
export const MAGI_2_DEFAULT_DURATION = 5;
export const MAGI_2_PROMPT_MAX_LENGTH = 15_000;
export const MAGI_2_MAX_REFERENCE_IMAGES = 10;
export const MAGI_2_MAX_REFERENCE_VIDEOS = 5;
export const MAGI_2_MAX_REFERENCE_AUDIOS = 5;
export const MAGI_2_MIN_REFERENCE_CLIP_SECONDS = 2;
export const MAGI_2_MAX_REFERENCE_CLIP_SECONDS = 30;
export const MAGI_2_MAX_REFERENCE_TOTAL_SECONDS = 30;
/** Matches the shared APIMart video provider lane. Leases stay renewable at 2 minutes. */
export const MAGI_2_DELIVERY_MS = 20 * 60 * 1000;
export const MAGI_2_DURATIONS = Array.from({ length: 27 }, (_, index) => index + 4);

export const MAGI_2_TEXT_ASPECT_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const;
export const MAGI_2_IMAGE_ASPECT_RATIOS = ["auto", "16:9", "9:16", "1:1", "4:3", "3:4"] as const;

export const MAGI_2_REFERENCE_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const MAGI_2_REFERENCE_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/ogg",
] as const;
export const MAGI_2_MAX_REFERENCE_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAGI_2_MAX_REFERENCE_AUDIO_BYTES = 20 * 1024 * 1024;

export type Magi2Mode = "text" | "image" | "reference";
export type Magi2TextAspectRatio = (typeof MAGI_2_TEXT_ASPECT_RATIOS)[number];
export type Magi2ImageAspectRatio = (typeof MAGI_2_IMAGE_ASPECT_RATIOS)[number];

export class Magi2RequestError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = "Magi2RequestError";
    this.field = field;
  }
}

export type Magi2GenerationInput = {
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

export type Magi2ApimartBody = {
  model: "magi-2";
  prompt: string;
  duration: number;
  resolution: "1080p";
  generate_audio: boolean;
  aspect_ratio?: string;
  image_urls?: string[];
  video_urls?: string[];
  audio_urls?: string[];
  omni_reference_task_type?: "reference";
};

const FORBIDDEN_PROVIDER_KEYS = [
  "video_url",
  "extend",
  "extension",
  "keyframes",
  "keyframe",
  "intermediate_keyframes",
  "edit",
] as const;

export function magi2AspectRatios(mode: Magi2Mode): readonly VideoAspectRatio[] {
  return mode === "image" ? MAGI_2_IMAGE_ASPECT_RATIOS : MAGI_2_TEXT_ASPECT_RATIOS;
}

/** Canvas text-to-video is first-frame mode with no attached frame. */
export function magi2CanvasMode(input: {
  videoInputMode?: VideoInputMode;
  referenceCount?: number;
}): Magi2Mode {
  if (input.videoInputMode === "reference") return "reference";
  if (input.videoInputMode === "start-end") return "image";
  if (input.videoInputMode === "first-frame" && (input.referenceCount ?? 0) > 0) return "image";
  return "text";
}

export function clampMagi2AspectRatio(input: {
  mode: Magi2Mode;
  aspectRatio: VideoAspectRatio;
}): VideoAspectRatio {
  const allowed = magi2AspectRatios(input.mode);
  return allowed.includes(input.aspectRatio) ? input.aspectRatio : allowed[0];
}

export function resolveMagi2Mode(request: Magi2GenerationInput): Magi2Mode {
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

export function assertMagi2Generation(request: Magi2GenerationInput): Magi2Mode {
  const prompt = request.prompt?.trim() ?? "";
  if (!prompt) throw new Magi2RequestError("prompt", "Prompt is required");
  if (prompt.length > MAGI_2_PROMPT_MAX_LENGTH) {
    throw new Magi2RequestError(
      "prompt",
      `Prompt must be at most ${MAGI_2_PROMPT_MAX_LENGTH} characters`,
    );
  }
  if (
    request.duration !== undefined &&
    (!Number.isInteger(request.duration) ||
      request.duration < MAGI_2_DURATIONS[0] ||
      request.duration > MAGI_2_DURATIONS[MAGI_2_DURATIONS.length - 1])
  ) {
    throw new Magi2RequestError(
      "duration",
      "Duration must be a whole number of seconds from 4 to 30",
    );
  }
  if (request.resolution !== undefined && request.resolution !== "1080p") {
    throw new Magi2RequestError("resolution", "MAGI-2 outputs 1080p only");
  }
  if (
    request.videoInputMode !== undefined &&
    request.videoInputMode !== "first-frame" &&
    request.videoInputMode !== "start-end" &&
    request.videoInputMode !== "reference"
  ) {
    throw new Magi2RequestError("videoInputMode", "Unsupported MAGI-2 input mode");
  }
  const audio = request.generateAudio ?? request.audio;
  if (audio !== undefined && typeof audio !== "boolean") {
    throw new Magi2RequestError("generateAudio", "Audio must be on or off");
  }

  const images = [...(request.referenceImages ?? [])];
  const videos = [...(request.referenceVideos ?? [])];
  const audios = [...(request.referenceAudios ?? [])];
  if (images.length > MAGI_2_MAX_REFERENCE_IMAGES) {
    throw new Magi2RequestError(
      "referenceImages",
      `MAGI-2 accepts at most ${MAGI_2_MAX_REFERENCE_IMAGES} reference images`,
    );
  }
  if (videos.length > MAGI_2_MAX_REFERENCE_VIDEOS) {
    throw new Magi2RequestError(
      "referenceVideos",
      `MAGI-2 accepts at most ${MAGI_2_MAX_REFERENCE_VIDEOS} reference videos`,
    );
  }
  if (audios.length > MAGI_2_MAX_REFERENCE_AUDIOS) {
    throw new Magi2RequestError(
      "referenceAudios",
      `MAGI-2 accepts at most ${MAGI_2_MAX_REFERENCE_AUDIOS} reference audio clips`,
    );
  }
  assertClipDurations("referenceVideoSeconds", videos.length, request.referenceVideoSeconds);
  assertClipDurations("referenceAudioSeconds", audios.length, request.referenceAudioSeconds);

  const mode = resolveMagi2Mode(request);
  const ratio = request.aspectRatio ?? (mode === "image" ? "auto" : "16:9");
  if (!magi2AspectRatios(mode).includes(ratio as VideoAspectRatio)) {
    throw new Magi2RequestError(
      "aspectRatio",
      mode === "image"
        ? "Image-to-video does not support 21:9. Omit the ratio or use auto to follow the first frame."
        : "This mode does not support that aspect ratio",
    );
  }

  const frames = request.startImage
    ? [request.startImage, ...(request.endImage ? [request.endImage] : [])]
    : images;
  if ((request.startImage || request.endImage) && images.length) {
    throw new Magi2RequestError(
      "referenceImages",
      "Frame generation cannot include reference images",
    );
  }
  if (mode === "image") {
    if (!request.startImage && !frames.length) {
      throw new Magi2RequestError("startImage", "Image-to-video requires a first frame");
    }
    if (request.endImage && !request.startImage) {
      throw new Magi2RequestError("startImage", "A last frame requires a first frame");
    }
    if (request.videoInputMode === "first-frame" && frames.length !== 1) {
      throw new Magi2RequestError("startImage", "First-frame mode accepts one image");
    }
    if (request.videoInputMode === "start-end" && frames.length !== 2) {
      throw new Magi2RequestError("endImage", "Start/end mode requires a first and last frame");
    }
    if (frames.length > 2) {
      throw new Magi2RequestError("referenceImages", "Image-to-video accepts at most two frames");
    }
    if (videos.length || audios.length) {
      throw new Magi2RequestError(
        "referenceVideos",
        "Reference video or audio switches the request to reference mode",
      );
    }
  }
  if (mode === "reference" && images.length + videos.length + audios.length < 1) {
    throw new Magi2RequestError(
      "referenceImages",
      "Reference mode requires an image, video, or audio clip",
    );
  }
  if (mode === "text" && (images.length || videos.length || audios.length || request.startImage)) {
    throw new Magi2RequestError("videoInputMode", "Text-to-video cannot include media");
  }
  return mode;
}

function assertClipDurations(
  field: "referenceVideoSeconds" | "referenceAudioSeconds",
  count: number,
  seconds: readonly number[] | undefined,
) {
  if (count === 0) {
    if (seconds?.length) throw new Magi2RequestError(field, "Clip durations require media URLs");
    return;
  }
  if (!seconds || seconds.length !== count) {
    throw new Magi2RequestError(field, "Each reference clip needs a duration in seconds");
  }
  let total = 0;
  for (const value of seconds) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < MAGI_2_MIN_REFERENCE_CLIP_SECONDS ||
      value > MAGI_2_MAX_REFERENCE_CLIP_SECONDS
    ) {
      throw new Magi2RequestError(field, "Each reference clip must be between 2 and 30 seconds");
    }
    total += value;
  }
  if (total > MAGI_2_MAX_REFERENCE_TOTAL_SECONDS) {
    throw new Magi2RequestError(
      field,
      "Reference clips of one media type must total at most 30 seconds",
    );
  }
}

export function buildMagi2ApimartBody(request: Magi2GenerationInput): Magi2ApimartBody {
  const mode = assertMagi2Generation(request);
  const prompt = request.prompt?.trim() ?? "";
  const body: Magi2ApimartBody = {
    model: MAGI_2_PROVIDER_MODEL,
    prompt,
    duration: request.duration ?? MAGI_2_DEFAULT_DURATION,
    resolution: "1080p",
    generate_audio: request.generateAudio ?? request.audio ?? true,
  };
  const ratio = request.aspectRatio ?? (mode === "image" ? "auto" : "16:9");
  if (mode === "image") {
    body.image_urls = request.startImage
      ? [request.startImage, ...(request.endImage ? [request.endImage] : [])]
      : [...(request.referenceImages ?? [])];
    body.aspect_ratio = ratio;
    return body;
  }
  body.aspect_ratio = ratio;
  if (mode === "reference") {
    body.omni_reference_task_type = "reference";
    if (request.referenceImages?.length) body.image_urls = [...request.referenceImages];
    if (request.referenceVideos?.length) body.video_urls = [...request.referenceVideos];
    if (request.referenceAudios?.length) body.audio_urls = [...request.referenceAudios];
  }
  return body;
}

export function magi2ProviderBodyHasEditControls(body: Record<string, unknown>): boolean {
  return FORBIDDEN_PROVIDER_KEYS.some((key) => key in body);
}

const VIDEO_SIGNATURES: Record<
  (typeof MAGI_2_REFERENCE_VIDEO_TYPES)[number],
  (bytes: Uint8Array) => boolean
> = {
  "video/mp4": (bytes) => includesAscii(bytes, "ftyp", 64),
  "video/quicktime": (bytes) => includesAscii(bytes, "ftyp", 64),
  "video/webm": (bytes) => startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]),
};

const AUDIO_SIGNATURES: Record<
  (typeof MAGI_2_REFERENCE_AUDIO_TYPES)[number],
  (bytes: Uint8Array) => boolean
> = {
  "audio/mpeg": (bytes) =>
    startsWith(bytes, [0x49, 0x44, 0x33]) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
  "audio/mp4": (bytes) => includesAscii(bytes, "ftyp", 64),
  "audio/wav": (bytes) => startsWithAscii(bytes, "RIFF") && includesAscii(bytes, "WAVE", 12),
  "audio/ogg": (bytes) => startsWithAscii(bytes, "OggS"),
};

export function referenceMediaMatchesDeclaredType(bytes: Uint8Array, contentType: string): boolean {
  const video = VIDEO_SIGNATURES[contentType as (typeof MAGI_2_REFERENCE_VIDEO_TYPES)[number]];
  if (video) return video(bytes);
  const audio = AUDIO_SIGNATURES[contentType as (typeof MAGI_2_REFERENCE_AUDIO_TYPES)[number]];
  return audio ? audio(bytes) : false;
}

export function magi2ReferenceMediaByteLimit(contentType: string): number | undefined {
  if ((MAGI_2_REFERENCE_VIDEO_TYPES as readonly string[]).includes(contentType)) {
    return MAGI_2_MAX_REFERENCE_VIDEO_BYTES;
  }
  if ((MAGI_2_REFERENCE_AUDIO_TYPES as readonly string[]).includes(contentType)) {
    return MAGI_2_MAX_REFERENCE_AUDIO_BYTES;
  }
  return undefined;
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

function startsWithAscii(bytes: Uint8Array, text: string): boolean {
  return includesAscii(bytes, text, text.length);
}

function includesAscii(bytes: Uint8Array, text: string, limit: number): boolean {
  const window = bytes.subarray(0, Math.min(bytes.length, limit));
  return new TextDecoder().decode(window).includes(text);
}

export function isMagi2Resolution(value: string | undefined): value is VideoResolution {
  return value === undefined || value === "1080p";
}

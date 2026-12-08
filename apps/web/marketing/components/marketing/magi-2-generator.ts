import {
  MAGI_2_DEFAULT_DURATION,
  MAGI_2_MAX_REFERENCE_AUDIOS,
  MAGI_2_MAX_REFERENCE_IMAGES,
  MAGI_2_MAX_REFERENCE_TOTAL_SECONDS,
  MAGI_2_MAX_REFERENCE_VIDEOS,
  MAGI_2_MODEL_ID,
  MAGI_2_PROMPT_MAX_LENGTH,
  type Magi2Mode,
  magi2AspectRatios,
  quoteVideoMicroUsd,
  type VideoAspectRatio,
} from "@repo/shared";
import { toLegacyCreditUnits } from "../../lib/legacy-credit-units";

export type Magi2Clip = { seconds: number; url: string };

export type Magi2GeneratorState = {
  prompt: string;
  mode: Magi2Mode;
  duration: number;
  aspectRatio: VideoAspectRatio;
  generateAudio: boolean;
  firstFrameUrl: string | null;
  lastFrameUrl: string | null;
  images: readonly string[];
  videos: readonly Magi2Clip[];
  audios: readonly Magi2Clip[];
  uploading: boolean;
};

export function magi2GeneratorCredits(duration: number): number {
  return toLegacyCreditUnits(
    quoteVideoMicroUsd({
      modelId: MAGI_2_MODEL_ID,
      duration,
      resolution: "1080p",
    }).microUsd,
  );
}

/** Null when the form can submit. The reason is a stable id for tests and copy. */
export function magi2SubmitBlock(state: Magi2GeneratorState): string | null {
  if (state.uploading) return "uploading";
  const prompt = state.prompt.trim();
  if (!prompt) return "prompt";
  if (prompt.length > MAGI_2_PROMPT_MAX_LENGTH) return "prompt-length";
  if (!Number.isInteger(state.duration) || state.duration < 4 || state.duration > 30)
    return "duration";
  if (!magi2AspectRatios(state.mode).includes(state.aspectRatio)) return "aspect";
  if (state.mode === "image" && !state.firstFrameUrl) return "first-frame";
  if (state.mode === "reference") {
    const count = state.images.length + state.videos.length + state.audios.length;
    if (count < 1) return "reference";
    if (state.images.length > MAGI_2_MAX_REFERENCE_IMAGES) return "images";
    if (state.videos.length > MAGI_2_MAX_REFERENCE_VIDEOS) return "videos";
    if (state.audios.length > MAGI_2_MAX_REFERENCE_AUDIOS) return "audios";
    if (!clipsFit(state.videos) || !clipsFit(state.audios)) return "clip-length";
  }
  return null;
}

function clipsFit(clips: readonly Magi2Clip[]): boolean {
  if (clips.some((clip) => clip.seconds < 2 || clip.seconds > 30)) return false;
  return (
    clips.reduce((total, clip) => total + clip.seconds, 0) <= MAGI_2_MAX_REFERENCE_TOTAL_SECONDS
  );
}

export function buildMagi2MarketingRequest(state: Magi2GeneratorState) {
  const prompt = state.prompt.trim();
  const shared = {
    prompt,
    model: MAGI_2_MODEL_ID,
    duration: state.duration || MAGI_2_DEFAULT_DURATION,
    resolution: "1080p" as const,
    aspectRatio: state.aspectRatio,
    generateAudio: state.generateAudio,
  };
  if (state.mode === "image") {
    return {
      ...shared,
      videoInputMode: state.lastFrameUrl ? ("start-end" as const) : ("first-frame" as const),
      startImage: state.firstFrameUrl ?? undefined,
      ...(state.lastFrameUrl ? { endImage: state.lastFrameUrl } : {}),
    };
  }
  if (state.mode === "reference") {
    return {
      ...shared,
      videoInputMode: "reference" as const,
      ...(state.images.length ? { referenceImages: [...state.images] } : {}),
      ...(state.videos.length
        ? {
            referenceVideos: state.videos.map((clip) => clip.url),
            referenceVideoSeconds: state.videos.map((clip) => clip.seconds),
          }
        : {}),
      ...(state.audios.length
        ? {
            referenceAudios: state.audios.map((clip) => clip.url),
            referenceAudioSeconds: state.audios.map((clip) => clip.seconds),
          }
        : {}),
    };
  }
  return shared;
}

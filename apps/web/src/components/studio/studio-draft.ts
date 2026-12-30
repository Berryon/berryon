import type {
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  KlingLongImageLength,
  KlingLongImageRole,
  KlingLongImageSkill,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoResolution,
} from "@repo/shared";
import { isRetiredModel } from "@repo/shared";
import {
  DEFAULT_LONG_IMAGE_OPTIONS,
  DEFAULT_MIDJOURNEY_OPTIONS,
  getStudioDefaults,
  getStudioVideoModel,
  type StudioLongImageState,
  type StudioMediaKind,
  type StudioVideoComposerMode,
} from "./studio-models";

const STORAGE_KEY = "berryon:studio:composer-draft:v2";
const LEGACY_V1_STORAGE_KEY = "berryon:studio:composer-draft:v1";
const DRAFT_TTL_MS = 30 * 60 * 1000;

export interface StudioDraft {
  kind: StudioMediaKind;
  prompt: string;
  videoModelId: string;
  imageModelId: string;
  videoComposerMode: StudioVideoComposerMode;
  videoAspectRatio: VideoAspectRatio;
  videoDuration: number;
  videoResolution?: VideoResolution;
  videoAudio: boolean;
  imageAspectRatio: AspectRatio;
  imageSize: ImageSize;
  imageQuality: ImageQuality;
  imageCount: number;
  imageBackground: ImageBackground;
  imageWidth?: number;
  imageHeight?: number;
  midjourneyOptions: MidjourneyOptions;
  longImageOptions: StudioLongImageState;
  savedAt: number;
}

const VALID_VIDEO_RATIOS = new Set<string>([
  "auto",
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
  "3:2",
  "2:3",
]);
const VALID_VIDEO_RESOLUTIONS = new Set<string>(["480p", "720p", "768p", "1080p", "2k", "4k"]);
const VALID_IMAGE_RATIOS = new Set<string>([
  "auto",
  "1:1",
  "1:4",
  "4:1",
  "1:8",
  "8:1",
  "3:2",
  "2:3",
  "4:3",
  "3:4",
  "5:4",
  "4:5",
  "16:9",
  "9:16",
  "21:9",
]);
const VALID_IMAGE_SIZES = new Set<string>(["0.5K", "1K", "2K", "3K", "4K", "8K"]);
const VALID_IMAGE_QUALITIES = new Set<string>(["low", "medium", "high"]);
const VALID_IMAGE_BACKGROUNDS = new Set<string>(["auto", "transparent", "opaque"]);
const VALID_LONG_SKILLS = new Set<string>(["ecommerce", "webpage"]);
const VALID_LONG_LENGTHS = new Set<string>(["short", "medium", "long"]);
const VALID_LONG_ROLES = new Set<string>(["style", "subject"]);

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function asPositiveInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function sanitizeMidjourneyDraft(raw: unknown): MidjourneyOptions {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_MIDJOURNEY_OPTIONS };
  const candidate = raw as Record<string, unknown>;
  const strength =
    typeof candidate.referenceStrength === "number" && Number.isFinite(candidate.referenceStrength)
      ? Math.max(0, Math.min(3, candidate.referenceStrength))
      : DEFAULT_MIDJOURNEY_OPTIONS.referenceStrength;
  return {
    hd: typeof candidate.hd === "boolean" ? candidate.hd : DEFAULT_MIDJOURNEY_OPTIONS.hd,
    raw: typeof candidate.raw === "boolean" ? candidate.raw : DEFAULT_MIDJOURNEY_OPTIONS.raw,
    referenceStrength: strength,
  };
}

function sanitizeLongImageDraft(raw: unknown): StudioLongImageState {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_LONG_IMAGE_OPTIONS };
  const candidate = raw as Record<string, unknown>;
  const skill =
    typeof candidate.skill === "string" && VALID_LONG_SKILLS.has(candidate.skill)
      ? (candidate.skill as KlingLongImageSkill)
      : DEFAULT_LONG_IMAGE_OPTIONS.skill;
  const length =
    typeof candidate.length === "string" && VALID_LONG_LENGTHS.has(candidate.length)
      ? (candidate.length as KlingLongImageLength)
      : DEFAULT_LONG_IMAGE_OPTIONS.length;
  const singleRole =
    typeof candidate.singleRole === "string" && VALID_LONG_ROLES.has(candidate.singleRole)
      ? (candidate.singleRole as KlingLongImageRole)
      : DEFAULT_LONG_IMAGE_OPTIONS.singleRole;
  return { skill, length, singleRole };
}

function parseDraftRecord(parsed: unknown, nowMs: number): StudioDraft | null {
  if (!parsed || typeof parsed !== "object") return null;
  const raw = parsed as Record<string, unknown>;
  if (
    (raw.kind !== "video" && raw.kind !== "image") ||
    typeof raw.prompt !== "string" ||
    typeof raw.savedAt !== "number" ||
    !Number.isFinite(raw.savedAt)
  ) {
    return null;
  }
  if (nowMs - raw.savedAt > DRAFT_TTL_MS || raw.savedAt > nowMs + 60_000) {
    return null;
  }

  const videoComposerMode: StudioVideoComposerMode =
    raw.videoComposerMode === "frames" ? "frames" : "reference";
  const videoModel = getStudioVideoModel(
    typeof raw.videoModelId === "string" ? raw.videoModelId : undefined,
  );
  const videoAspectRatio: VideoAspectRatio =
    typeof raw.videoAspectRatio === "string" && VALID_VIDEO_RATIOS.has(raw.videoAspectRatio)
      ? (raw.videoAspectRatio as VideoAspectRatio)
      : "9:16";
  const videoResolution: VideoResolution | undefined =
    typeof raw.videoResolution === "string" && VALID_VIDEO_RESOLUTIONS.has(raw.videoResolution)
      ? (raw.videoResolution as VideoResolution)
      : undefined;
  const imageAspectRatio: AspectRatio =
    typeof raw.imageAspectRatio === "string" && VALID_IMAGE_RATIOS.has(raw.imageAspectRatio)
      ? (raw.imageAspectRatio as AspectRatio)
      : "3:4";
  const imageSize: ImageSize =
    typeof raw.imageSize === "string" && VALID_IMAGE_SIZES.has(raw.imageSize)
      ? (raw.imageSize as ImageSize)
      : "1K";
  const imageQuality: ImageQuality =
    typeof raw.imageQuality === "string" && VALID_IMAGE_QUALITIES.has(raw.imageQuality)
      ? (raw.imageQuality as ImageQuality)
      : "medium";
  const imageBackground: ImageBackground =
    typeof raw.imageBackground === "string" && VALID_IMAGE_BACKGROUNDS.has(raw.imageBackground)
      ? (raw.imageBackground as ImageBackground)
      : "auto";
  const imageCountRaw = asPositiveInt(raw.imageCount) ?? 1;

  return {
    kind: raw.kind,
    prompt: raw.prompt,
    videoModelId:
      typeof raw.videoModelId === "string" &&
      raw.videoModelId.trim() &&
      !isRetiredModel(raw.videoModelId)
        ? raw.videoModelId
        : getStudioDefaults().videoModelId,
    imageModelId:
      typeof raw.imageModelId === "string" &&
      raw.imageModelId.trim() &&
      !isRetiredModel(raw.imageModelId)
        ? raw.imageModelId
        : getStudioDefaults().imageModelId,
    videoComposerMode,
    videoAspectRatio:
      videoModel.config.referenceModeAspectRatios && !videoModel.ratios.includes(videoAspectRatio)
        ? videoModel.defaultRatio
        : videoAspectRatio,
    videoDuration: asPositiveInt(raw.videoDuration) ?? 5,
    videoResolution,
    videoAudio: typeof raw.videoAudio === "boolean" ? raw.videoAudio : true,
    imageAspectRatio,
    imageSize,
    imageQuality,
    imageCount: Math.max(1, Math.min(4, imageCountRaw)),
    imageBackground,
    imageWidth: asPositiveInt(raw.imageWidth),
    imageHeight: asPositiveInt(raw.imageHeight),
    midjourneyOptions: sanitizeMidjourneyDraft(raw.midjourneyOptions),
    longImageOptions: sanitizeLongImageDraft(raw.longImageOptions),
    savedAt: raw.savedAt,
  };
}

export function saveStudioDraft(draft: Omit<StudioDraft, "savedAt">): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const payload: StudioDraft = { ...draft, savedAt: Date.now() };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    return;
  }
}

export function readStudioDraft(nowMs = Date.now()): StudioDraft | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const rawV2 = storage.getItem(STORAGE_KEY);
    if (rawV2) {
      const sanitized = parseDraftRecord(JSON.parse(rawV2), nowMs);
      if (!sanitized) {
        storage.removeItem(STORAGE_KEY);
        return null;
      }
      return sanitized;
    }
    const rawV1 = storage.getItem(LEGACY_V1_STORAGE_KEY);
    if (!rawV1) return null;
    const migrated = parseDraftRecord(JSON.parse(rawV1), nowMs);
    storage.removeItem(LEGACY_V1_STORAGE_KEY);
    if (!migrated) return null;
    storage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    try {
      storage.removeItem(STORAGE_KEY);
      storage.removeItem(LEGACY_V1_STORAGE_KEY);
    } catch {
      return null;
    }
    return null;
  }
}

export function clearStudioDraft(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
    storage.removeItem(LEGACY_V1_STORAGE_KEY);
  } catch {
    return;
  }
}

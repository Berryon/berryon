import type {
  AIModel,
  AspectRatio,
  ImageBackground,
  ImageQuality,
  ImageSize,
  MidjourneyOptions,
  VideoAspectRatio,
  VideoModel,
  VideoResolution,
} from "@repo/shared";
import { getImageModelConfig, getVideoModelConfig } from "@repo/shared";

/**
 * Per-project persisted preferences for direct image/video generation.
 * We deliberately persist only serializable values (model ids + param values),
 * never the full model config objects. On read-back we rehydrate configs from
 * the shared registries and clamp everything through the shared policy so a
 * stale/corrupted value can never produce an invalid request.
 */

export const DIRECT_GENERATION_PREFERENCES_STORAGE_KEY =
  "berryon:chat-direct-generation-preferences";

export interface PersistedImagePreferences {
  modelId: string;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  numberOfImages: number;
  quality?: ImageQuality;
  background?: ImageBackground;
  width?: number;
  height?: number;
  midjourneyOptions?: MidjourneyOptions;
  longImageSkill?: "ecommerce" | "webpage";
  longImageLength?: "short" | "medium" | "long";
  webpageSingleRole?: "style" | "subject";
}

export interface PersistedVideoPreferences {
  modelId: string;
  videoAspectRatio: VideoAspectRatio;
  videoInputMode?: import("@repo/shared").VideoInputMode;
  videoDuration: number;
  videoResolution?: VideoResolution;
}

export interface PersistedDirectGenerationPreferences {
  image: PersistedImagePreferences;
  video: PersistedVideoPreferences;
}

export interface StoredDirectGenerationPreferences {
  version: 1;
  byProject: Record<string, PersistedDirectGenerationPreferences>;
}

function isAspectRatio(value: unknown): value is AspectRatio {
  return (
    typeof value === "string" &&
    [
      "auto",
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "5:4",
      "4:5",
      "16:9",
      "9:16",
      "21:9",
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ].includes(value)
  );
}

function isImageSize(value: unknown): value is ImageSize {
  return typeof value === "string" && ["0.5K", "1K", "2K", "3K", "4K", "8K"].includes(value);
}

function isImageBackground(value: unknown): value is ImageBackground {
  return typeof value === "string" && ["auto", "transparent", "opaque"].includes(value);
}

function isVideoAspectRatio(value: unknown): value is VideoAspectRatio {
  return (
    typeof value === "string" &&
    ["auto", "21:9", "16:9", "9:16", "1:1", "4:3", "3:4"].includes(value)
  );
}

function isVideoResolution(value: unknown): value is VideoResolution {
  return typeof value === "string" && ["480p", "720p", "1080p"].includes(value);
}

function isImageQuality(value: unknown): value is ImageQuality {
  return typeof value === "string" && ["low", "medium", "high"].includes(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isMidjourneyOptions(value: unknown): value is MidjourneyOptions {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const options = value as Partial<MidjourneyOptions>;
  if (typeof options.referenceStrength !== "number") return false;
  return true;
}

function parseImagePreferences(raw: unknown): PersistedImagePreferences | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Partial<PersistedImagePreferences>;
  if (typeof value.modelId !== "string") return null;
  try {
    if (!getImageModelConfig(value.modelId as AIModel)) return null;
  } catch {
    return null;
  }
  if (!isAspectRatio(value.aspectRatio)) return null;
  if (!isImageSize(value.imageSize)) return null;
  if (!isPositiveNumber(value.numberOfImages)) return null;

  return {
    modelId: value.modelId,
    aspectRatio: value.aspectRatio,
    imageSize: value.imageSize,
    numberOfImages: Math.floor(value.numberOfImages),
    quality: isImageQuality(value.quality) ? value.quality : undefined,
    ...(isImageBackground(value.background) ? { background: value.background } : {}),
    width: isPositiveNumber(value.width) ? Math.floor(value.width) : undefined,
    height: isPositiveNumber(value.height) ? Math.floor(value.height) : undefined,
    midjourneyOptions: isMidjourneyOptions(value.midjourneyOptions)
      ? value.midjourneyOptions
      : undefined,
    ...(value.longImageSkill === "webpage" || value.longImageSkill === "ecommerce"
      ? { longImageSkill: value.longImageSkill }
      : {}),
    ...(value.longImageLength === "short" ||
    value.longImageLength === "medium" ||
    value.longImageLength === "long"
      ? { longImageLength: value.longImageLength }
      : {}),
    ...(value.webpageSingleRole === "style" || value.webpageSingleRole === "subject"
      ? { webpageSingleRole: value.webpageSingleRole }
      : {}),
  };
}

function parseVideoPreferences(raw: unknown): PersistedVideoPreferences | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Partial<PersistedVideoPreferences>;
  if (typeof value.modelId !== "string") return null;
  try {
    if (!getVideoModelConfig(value.modelId as VideoModel)) return null;
  } catch {
    return null;
  }
  if (!isVideoAspectRatio(value.videoAspectRatio)) return null;
  if (!isPositiveNumber(value.videoDuration)) return null;

  return {
    modelId: value.modelId,
    videoAspectRatio: value.videoAspectRatio,
    videoInputMode:
      value.videoInputMode === "start-end" ||
      value.videoInputMode === "reference" ||
      value.videoInputMode === "first-frame"
        ? value.videoInputMode
        : undefined,
    videoDuration: Math.floor(value.videoDuration),
    videoResolution: isVideoResolution(value.videoResolution) ? value.videoResolution : undefined,
  };
}

function isStoredPreferences(value: unknown): value is StoredDirectGenerationPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const stored = value as Partial<StoredDirectGenerationPreferences>;
  if (stored.version !== 1) return false;
  if (!stored.byProject || typeof stored.byProject !== "object" || Array.isArray(stored.byProject))
    return false;
  return true;
}

function getStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readDirectGenerationPreferences(): StoredDirectGenerationPreferences {
  const storage = getStorage();
  if (!storage) return { version: 1, byProject: {} };

  try {
    const raw = storage.getItem(DIRECT_GENERATION_PREFERENCES_STORAGE_KEY);
    if (!raw) return { version: 1, byProject: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPreferences(parsed)) return { version: 1, byProject: {} };

    const byProject: Record<string, PersistedDirectGenerationPreferences> = {};
    for (const [projectId, projectPreferences] of Object.entries(parsed.byProject)) {
      if (!projectPreferences || typeof projectPreferences !== "object") continue;
      const image = parseImagePreferences(
        (projectPreferences as Partial<PersistedDirectGenerationPreferences>).image,
      );
      const video = parseVideoPreferences(
        (projectPreferences as Partial<PersistedDirectGenerationPreferences>).video,
      );
      if (!image || !video) continue;
      byProject[projectId] = { image, video };
    }

    return { version: 1, byProject };
  } catch {
    return { version: 1, byProject: {} };
  }
}

export function writeDirectGenerationPreferences(
  projectId: string,
  preferences: PersistedDirectGenerationPreferences,
): void {
  const storage = getStorage();
  if (!storage || !projectId) return;

  try {
    const current = readDirectGenerationPreferences();
    current.byProject[projectId] = preferences;
    storage.setItem(DIRECT_GENERATION_PREFERENCES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage is best-effort; preferences still apply for this session.
  }
}

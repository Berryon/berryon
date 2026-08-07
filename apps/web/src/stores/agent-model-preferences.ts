import type { AIModel, VideoModel } from "@repo/shared";
import { getImageModelConfig, getVideoModelConfig } from "@repo/shared";
import type { MediaMode } from "./ai-store-constants";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL } from "./ai-store-constants";

/**
 * Per-project persisted preferences for the Agent composer model picker
 * (Auto switch + selected image/video models + active media tab).
 *
 * We persist only model ids and the media mode, never full config objects.
 * On read-back we rehydrate configs from the shared registries so stale or
 * corrupted values can never produce an invalid request.
 */

export const AGENT_MODEL_PREFERENCES_STORAGE_KEY = "berryon:chat-agent-model-preferences";

export interface PersistedAgentModelPreferences {
  mediaMode: MediaMode;
  autoModel: boolean;
  imageModelIds: string[];
  videoModelIds: string[];
}

export interface StoredAgentModelPreferences {
  version: 1;
  byProject: Record<string, PersistedAgentModelPreferences>;
}

function isMediaMode(value: unknown): value is MediaMode {
  return value === "image" || value === "video";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isStoredPreferences(value: unknown): value is StoredAgentModelPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const stored = value as Partial<StoredAgentModelPreferences>;
  if (stored.version !== 1) return false;
  if (!stored.byProject || typeof stored.byProject !== "object" || Array.isArray(stored.byProject))
    return false;
  return true;
}

function getStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function readAgentModelPreferences(): StoredAgentModelPreferences {
  const storage = getStorage();
  if (!storage) return { version: 1, byProject: {} };

  try {
    const raw = storage.getItem(AGENT_MODEL_PREFERENCES_STORAGE_KEY);
    if (!raw) return { version: 1, byProject: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPreferences(parsed)) return { version: 1, byProject: {} };

    const byProject: Record<string, PersistedAgentModelPreferences> = {};
    for (const [projectId, projectPreferences] of Object.entries(parsed.byProject)) {
      if (!projectPreferences || typeof projectPreferences !== "object") continue;
      const value = projectPreferences as Partial<PersistedAgentModelPreferences>;
      if (!isMediaMode(value.mediaMode)) continue;
      if (typeof value.autoModel !== "boolean") continue;
      if (!isStringArray(value.imageModelIds) || !isStringArray(value.videoModelIds)) continue;

      // Re-validate every persisted model id against the shared registries so a
      // removed/renamed model cannot leak into the picker.
      const imageModelIds = value.imageModelIds.filter((id) => {
        try {
          return Boolean(getImageModelConfig(id as AIModel));
        } catch {
          return false;
        }
      });
      const videoModelIds = value.videoModelIds.filter((id) => {
        try {
          return Boolean(getVideoModelConfig(id as VideoModel));
        } catch {
          return false;
        }
      });
      byProject[projectId] = {
        mediaMode: value.mediaMode,
        autoModel: value.autoModel,
        imageModelIds,
        videoModelIds,
      };
    }

    return { version: 1, byProject };
  } catch {
    return { version: 1, byProject: {} };
  }
}

export function writeAgentModelPreferences(
  projectId: string,
  preferences: PersistedAgentModelPreferences,
): void {
  const storage = getStorage();
  if (!storage || !projectId) return;

  try {
    const current = readAgentModelPreferences();
    current.byProject[projectId] = preferences;
    storage.setItem(AGENT_MODEL_PREFERENCES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage is best-effort; preferences still apply for this session.
  }
}

/** Defaults used when a project has no saved preferences yet. */
export function getDefaultAgentModelPreferences(): PersistedAgentModelPreferences {
  return {
    mediaMode: "image",
    autoModel: true,
    imageModelIds: [DEFAULT_MODEL.id],
    videoModelIds: [DEFAULT_VIDEO_MODEL.id],
  };
}

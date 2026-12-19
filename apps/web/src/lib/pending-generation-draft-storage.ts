import { getImageModelConfig, isOfficialSkillId } from "@repo/shared";
import type { PendingGenerationDraft } from "@/lib/generation-params";

import { homeSubmissionSchema } from "./home-skill-submission";
import { resolveVideoModelConfig } from "./video-model-catalog";

const STORAGE_PREFIX = "berryon:pending-generation-draft:";

interface DraftStorage {
  getItem: (key: string) => string | null;
  removeItem: (key: string) => void;
  setItem: (key: string, value: string) => void;
}

type StoredPendingGenerationDraft = PendingGenerationDraft;

function getStorageKey(projectId: string) {
  return `${STORAGE_PREFIX}${projectId}`;
}

function getSessionStorage(): DraftStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isStoredPendingGenerationDraft(value: unknown): value is StoredPendingGenerationDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const draft = value as Partial<StoredPendingGenerationDraft>;
  return typeof draft.prompt === "string" && !!draft.params && typeof draft.params === "object";
}

export function savePendingGenerationDraft(
  projectId: string,
  draft: PendingGenerationDraft,
  storage = getSessionStorage(),
) {
  if (!storage) return false;

  const storedDraft: StoredPendingGenerationDraft = {
    prompt: draft.prompt,
    mode: draft.mode,
    skill: draft.skill,
    homeSubmission: draft.homeSubmission,
    params: draft.params,
    recipe: draft.recipe,
    referenceImages: draft.referenceImages,
    autoSubmit: draft.autoSubmit,
  };

  try {
    storage.setItem(getStorageKey(projectId), JSON.stringify(storedDraft));
    return true;
  } catch {
    return false;
  }
}

export function hasPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  if (!storage) return false;
  return readPendingGenerationDraft(projectId, storage) !== null;
}

export function readPendingGenerationDraft(
  projectId: string,
  storage = getSessionStorage(),
): PendingGenerationDraft | null {
  if (!storage) return null;

  const key = getStorageKey(projectId);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPendingGenerationDraft(parsed)) return null;
    if (parsed.homeSubmission && !homeSubmissionSchema.safeParse(parsed.homeSubmission).success)
      return null;
    if (parsed.mode !== undefined && parsed.mode !== "agent") return null;
    if (
      parsed.skill &&
      (typeof parsed.skill.skillId !== "string" ||
        !parsed.skill.skillId ||
        typeof parsed.skill.title !== "string")
    )
      return null;
    if (parsed.params.mediaMode !== "image" && parsed.params.mediaMode !== "video") return null;
    if (
      parsed.referenceImages &&
      (!Array.isArray(parsed.referenceImages) ||
        !parsed.referenceImages.every((url) => typeof url === "string" && /^https?:\/\//.test(url)))
    )
      return null;
    if (parsed.skill && !isOfficialSkillId(parsed.skill.skillId)) delete parsed.skill;
    // Models come from the current registry, never from a stale serialized config.
    const currentModel = getImageModelConfig(parsed.params.currentModel.id);
    const currentVideoModel =
      resolveVideoModelConfig(parsed.params.currentVideoModel.id) ??
      parsed.params.currentVideoModel;
    return {
      ...parsed,
      params: {
        ...parsed.params,
        currentModel,
        currentVideoModel,
      },
    };
  } catch {
    return null;
  }
}

export function discardPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(getStorageKey(projectId));
  } catch {
    /* Storage may be blocked. */
  }
}

import type { PendingGenerationDraft } from "@/lib/generation-params";
import { logHomeGenerationHandoff } from "@/lib/home-generation-handoff-debug";

const STORAGE_PREFIX = "berryon:pending-generation-draft:";

interface DraftStorage {
  getItem: (key: string) => string | null;
  removeItem: (key: string) => void;
  setItem: (key: string, value: string) => void;
}

type StoredPendingGenerationDraft = Omit<PendingGenerationDraft, "referenceFile">;

function getStorageKey(projectId: string) {
  return `${STORAGE_PREFIX}${projectId}`;
}

function getSessionStorage(): DraftStorage | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage;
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
  const key = getStorageKey(projectId);
  if (!storage) {
    logHomeGenerationHandoff("storage.save.unavailable", { projectId, key });
    return;
  }

  const storedDraft: StoredPendingGenerationDraft = {
    prompt: draft.prompt,
    params: draft.params,
    recipe: draft.recipe,
  };

  try {
    const serialized = JSON.stringify(storedDraft);
    storage.setItem(key, serialized);
    logHomeGenerationHandoff("storage.save.success", {
      hasReferenceFile: Boolean(draft.referenceFile),
      key,
      mediaMode: draft.params.mediaMode,
      projectId,
      promptLength: draft.prompt.length,
      recipeInputKind: draft.recipe?.inputKind ?? null,
      serializedLength: serialized.length,
      stored: storage.getItem(key) !== null,
    });
  } catch (error) {
    logHomeGenerationHandoff("storage.save.error", {
      error: error instanceof Error ? error.message : String(error),
      key,
      projectId,
    });
    // Session storage may be unavailable in private or constrained contexts.
  }
}

export function hasPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  const key = getStorageKey(projectId);
  if (!storage) {
    logHomeGenerationHandoff("storage.has.unavailable", { projectId, key });
    return false;
  }
  const hasDraft = storage.getItem(key) !== null;
  logHomeGenerationHandoff("storage.has.result", { hasDraft, key, projectId });
  return hasDraft;
}

export function takePendingGenerationDraft(
  projectId: string,
  storage = getSessionStorage(),
): PendingGenerationDraft | null {
  const key = getStorageKey(projectId);
  if (!storage) {
    logHomeGenerationHandoff("storage.take.unavailable", { projectId, key });
    return null;
  }

  const raw = storage.getItem(key);
  storage.removeItem(key);
  logHomeGenerationHandoff("storage.take.read", {
    key,
    projectId,
    rawLength: raw?.length ?? 0,
    rawPresent: raw !== null,
  });
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPendingGenerationDraft(parsed)) {
      logHomeGenerationHandoff("storage.take.invalid", { key, projectId });
      return null;
    }
    logHomeGenerationHandoff("storage.take.success", {
      key,
      mediaMode: parsed.params.mediaMode,
      projectId,
      promptLength: parsed.prompt.length,
      recipeInputKind: parsed.recipe?.inputKind ?? null,
    });
    return parsed;
  } catch (error) {
    logHomeGenerationHandoff("storage.take.parseError", {
      error: error instanceof Error ? error.message : String(error),
      key,
      projectId,
    });
    return null;
  }
}

export function discardPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  const key = getStorageKey(projectId);
  if (!storage) {
    logHomeGenerationHandoff("storage.discard.unavailable", { projectId, key });
    return;
  }
  storage.removeItem(key);
  logHomeGenerationHandoff("storage.discard.done", { key, projectId });
}

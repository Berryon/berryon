import type { PendingGenerationDraft } from "@/lib/generation-params";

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
  if (!storage) return;

  const storedDraft: StoredPendingGenerationDraft = {
    prompt: draft.prompt,
    params: draft.params,
    recipe: draft.recipe,
    referenceImages: draft.referenceImages,
  };

  try {
    storage.setItem(getStorageKey(projectId), JSON.stringify(storedDraft));
  } catch {
    // Session storage may be unavailable in private or constrained contexts.
  }
}

export function hasPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  if (!storage) return false;
  return storage.getItem(getStorageKey(projectId)) !== null;
}

export function takePendingGenerationDraft(
  projectId: string,
  storage = getSessionStorage(),
): PendingGenerationDraft | null {
  if (!storage) return null;

  const key = getStorageKey(projectId);
  const raw = storage.getItem(key);
  storage.removeItem(key);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPendingGenerationDraft(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function discardPendingGenerationDraft(projectId: string, storage = getSessionStorage()) {
  if (!storage) return;
  storage.removeItem(getStorageKey(projectId));
}

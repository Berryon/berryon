import { editTextLabSampleIdSchema } from "@repo/shared";
import { serializeEditTextLabJson } from "./edit-text-lab-report";
import { createEmptyEditTextLabState, snapshotEditTextLabState } from "./edit-text-lab-state";
import {
  EDIT_TEXT_LAB_STATE_VERSION,
  EDIT_TEXT_LAB_STORAGE_KEY,
  type EditTextLabState,
  type EditTextLabStorage,
} from "./edit-text-lab-types";

export { EDIT_TEXT_LAB_STORAGE_KEY } from "./edit-text-lab-types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function deserializeEditTextLabState(raw: string | null): EditTextLabState {
  if (!raw) return createEmptyEditTextLabState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== EDIT_TEXT_LAB_STATE_VERSION) {
      return createEmptyEditTextLabState();
    }
    if (!isRecord(parsed.selections)) return createEmptyEditTextLabState();
    const validBase = snapshotEditTextLabState({ ...parsed, selections: {} });
    const selections: EditTextLabState["selections"] = {};
    for (const [sampleId, attemptId] of Object.entries(parsed.selections)) {
      const parsedSampleId = editTextLabSampleIdSchema.safeParse(sampleId);
      if (!parsedSampleId.success || typeof attemptId !== "string") continue;
      const attempt = validBase.attempts.find((candidate) => candidate.attemptId === attemptId);
      if (attempt?.sampleId === parsedSampleId.data) selections[parsedSampleId.data] = attemptId;
    }
    return snapshotEditTextLabState({ ...validBase, selections });
  } catch {
    return createEmptyEditTextLabState();
  }
}

export function loadEditTextLabState(
  storage: Pick<EditTextLabStorage, "getItem">,
): EditTextLabState {
  try {
    return deserializeEditTextLabState(storage.getItem(EDIT_TEXT_LAB_STORAGE_KEY));
  } catch {
    return createEmptyEditTextLabState();
  }
}

export function saveEditTextLabState(
  state: EditTextLabState,
  storage: Pick<EditTextLabStorage, "setItem">,
): void {
  const serialized = serializeEditTextLabJson(state);
  try {
    storage.setItem(EDIT_TEXT_LAB_STORAGE_KEY, serialized);
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
}

export function clearEditTextLabSession(storage: Pick<EditTextLabStorage, "removeItem">): void {
  try {
    storage.removeItem(EDIT_TEXT_LAB_STORAGE_KEY);
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
}

export function getEditTextLabBrowserStorage(): EditTextLabStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

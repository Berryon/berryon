import type { CreateProject } from "@repo/shared";

/** createProjectSchema/updateProjectSchema cap project names at 100 characters. */
export const PROJECT_NAME_MAX_LENGTH = 100;

export interface ProjectActionTarget {
  id: string;
  name: string;
}

export type ProjectAction =
  | { kind: "create"; payload: CreateProject }
  | { kind: "rename"; target: ProjectActionTarget; payload: { name: string } }
  | { kind: "move"; target: ProjectActionTarget; payload: { folderId: string | null } }
  | { kind: "delete"; target: ProjectActionTarget };

export type ProjectActionState =
  | { status: "idle" }
  | { status: "pending"; action: ProjectAction }
  | { status: "error"; action: ProjectAction; message: string };

export type ProjectNameValidationReason = "empty" | "too-long" | "unchanged";

export type ProjectNameValidation =
  | { ok: true; name: string }
  | { ok: false; reason: ProjectNameValidationReason };

/** Trim before validating so retries always send the same normalized payload. */
export function validateProjectName(name: string, currentName?: string): ProjectNameValidation {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (trimmed.length > PROJECT_NAME_MAX_LENGTH) return { ok: false, reason: "too-long" };
  if (currentName !== undefined && trimmed === currentName.trim())
    return { ok: false, reason: "unchanged" };
  return { ok: true, name: trimmed };
}

export function createProjectAction(payload: CreateProject): ProjectAction {
  return { kind: "create", payload: structuredClone(payload) };
}

export function renameProjectAction(target: ProjectActionTarget, name: string): ProjectAction {
  return {
    kind: "rename",
    target: { id: target.id, name: target.name },
    payload: { name },
  };
}

export function deleteProjectAction(target: ProjectActionTarget): ProjectAction {
  return { kind: "delete", target: { id: target.id, name: target.name } };
}

export type ProjectMoveTarget = ProjectActionTarget & { folderId?: string | null };

/** Adds a move action whose folder payload is snapshotted for a later retry. */
export function moveProjectAction(
  target: ProjectMoveTarget,
  folderId: string | null,
): ProjectAction {
  return {
    kind: "move",
    target: { id: target.id, name: target.name },
    payload: { folderId: folderId ?? null },
  };
}

export type ProjectFolderMoveValidation =
  | { ok: true; folderId: string | null }
  | { ok: false; reason: "unchanged" };

/** null means Unfiled; moving to the current folder must not issue a request. */
export function validateProjectFolderMove(
  currentFolderId: string | null | undefined,
  targetFolderId: string | null | undefined,
): ProjectFolderMoveValidation {
  const current = currentFolderId ?? null;
  const target = targetFolderId ?? null;
  if (current === target) return { ok: false, reason: "unchanged" };
  return { ok: true, folderId: target };
}

export function beginProjectAction(action: ProjectAction): ProjectActionState {
  return { status: "pending", action };
}

/** Keep the failed action snapshot so retry reuses the same target and payload. */
export function failProjectAction(state: ProjectActionState, message: string): ProjectActionState {
  if (state.status !== "pending") return state;
  return { status: "error", action: state.action, message };
}

export function settleProjectAction(): ProjectActionState {
  return { status: "idle" };
}

export function getRetryAction(state: ProjectActionState): ProjectAction | null {
  return state.status === "error" ? state.action : null;
}

export function getProjectActionError(
  state: ProjectActionState,
): { action: ProjectAction; message: string } | null {
  return state.status === "error" ? { action: state.action, message: state.message } : null;
}

export function isProjectActionPending(state: ProjectActionState): boolean {
  return state.status === "pending";
}

/** Lets a list row disable itself while that project's action is in flight. */
export function projectActionTargetsProject(action: ProjectAction, projectId: string): boolean {
  return action.kind !== "create" && action.target.id === projectId;
}

export const PROJECT_ACTION_ERROR_MAX_AGE_MS = 60_000;

export interface ProjectActionStoreEntry {
  state: ProjectActionState;
  updatedAt: number;
}

const IDLE_STORE_ENTRY: ProjectActionStoreEntry = { state: { status: "idle" }, updatedAt: 0 };

export interface ProjectActionStore {
  get(scope: string): ProjectActionStoreEntry;
  set(scope: string, state: ProjectActionState): void;
  subscribe(listener: () => void): () => void;
}

/**
 * Keeps failed actions observable outside a component's lifetime. Deleting a project is
 * optimistic: the list cache drops the card (unmounting its menu) before the request
 * settles, so the failure dialog and its retry snapshot must survive that remount.
 */
export function createProjectActionStore(now: () => number = Date.now): ProjectActionStore {
  const entries = new Map<string, ProjectActionStoreEntry>();
  const listeners = new Set<() => void>();
  return {
    get(scope) {
      return entries.get(scope) ?? IDLE_STORE_ENTRY;
    },
    set(scope, state) {
      const previous = entries.get(scope)?.state;
      if (previous === state) return;
      if (state.status === "idle") {
        if (!entries.delete(scope)) return;
      } else {
        entries.set(scope, { state, updatedAt: now() });
      }
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

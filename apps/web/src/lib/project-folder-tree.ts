import type { ProjectFolder } from "@repo/shared";

export const PROJECT_FOLDER_NAME_MAX_LENGTH = 100;

export interface ProjectFolderNode {
  folder: ProjectFolder;
  depth: number;
  children: ProjectFolderNode[];
}

export interface ProjectFolderOption {
  folder: ProjectFolder;
  depth: number;
}

function isProjectFolder(value: unknown): value is ProjectFolder {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    record.id.length > 0 &&
    typeof record.name === "string" &&
    (record.parentId === null || typeof record.parentId === "string")
  );
}

/**
 * `/project-folders/list` returns a flat array; accept a `{folders}` wrapper too so the UI does
 * not break if the API later nests its payload. Malformed rows are dropped, not rendered.
 */
export function projectFoldersFromResponse(data: unknown): ProjectFolder[] {
  const candidate = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { folders?: unknown }).folders)
      ? (data as { folders: unknown[] }).folders
      : [];
  const seen = new Set<string>();
  const folders: ProjectFolder[] = [];
  for (const row of candidate) {
    if (!isProjectFolder(row) || seen.has(row.id)) continue;
    seen.add(row.id);
    folders.push(row);
  }
  return folders;
}

export function projectFolderFromResponse(data: unknown): ProjectFolder | null {
  if (isProjectFolder(data)) return data;
  if (data && typeof data === "object" && isProjectFolder((data as { folder?: unknown }).folder))
    return (data as { folder: ProjectFolder }).folder;
  return null;
}

/** Stable folder order: explicit sortOrder first, then name; never pagination order. */
export function compareProjectFolders(a: ProjectFolder, b: ProjectFolder) {
  const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  if (orderDiff !== 0) return orderDiff;
  return a.name.localeCompare(b.name);
}

/**
 * Build the nested folder tree from the flat API list. Parent ids that are unknown, self-referential
 * or cyclic are promoted to roots so no folder disappears from the tree.
 */
export function buildProjectFolderTree(folders: readonly ProjectFolder[]): ProjectFolderNode[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const childrenByParent = new Map<string | null, ProjectFolder[]>();
  const sortedFolders = [...folders].sort(compareProjectFolders);
  for (const folder of sortedFolders) {
    const validParent =
      folder.parentId !== null && folder.parentId !== folder.id && byId.has(folder.parentId)
        ? folder.parentId
        : null;
    const siblings = childrenByParent.get(validParent);
    if (siblings) siblings.push(folder);
    else childrenByParent.set(validParent, [folder]);
  }
  const visited = new Set<string>();
  const buildLevel = (
    parentId: string | null,
    depth: number,
    ancestors: ReadonlySet<string>,
  ): ProjectFolderNode[] => {
    const nodes: ProjectFolderNode[] = [];
    for (const folder of childrenByParent.get(parentId) ?? []) {
      if (visited.has(folder.id) || ancestors.has(folder.id)) continue;
      visited.add(folder.id);
      const nextAncestors = new Set(ancestors).add(folder.id);
      nodes.push({
        folder,
        depth,
        children: buildLevel(folder.id, depth + 1, nextAncestors),
      });
    }
    return nodes;
  };
  const roots = buildLevel(null, 0, new Set());
  // Cyclic islands have no reachable root; keep them visible as roots instead of hiding them.
  for (const folder of sortedFolders) {
    if (visited.has(folder.id)) continue;
    visited.add(folder.id);
    roots.push({
      folder,
      depth: 0,
      children: buildLevel(folder.id, 1, new Set([folder.id])),
    });
  }
  return roots;
}

/** Root → leaf folder chain; unknown ids and cycles resolve to an empty/partial path. */
export function projectFolderPath(
  folders: readonly ProjectFolder[],
  folderId: string,
): ProjectFolder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: ProjectFolder[] = [];
  const seen = new Set<string>();
  let cursor = byId.get(folderId);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    path.unshift(cursor);
    cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId);
  }
  return path;
}

export function projectFolderById(
  folders: readonly ProjectFolder[],
  folderId: string | null | undefined,
) {
  if (folderId === null || folderId === undefined) return null;
  return folders.find((folder) => folder.id === folderId) ?? null;
}

/** Folder id plus every descendant id; cycle-safe. */
export function projectFolderSubtreeIds(
  folders: readonly ProjectFolder[],
  folderId: string,
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId === null) continue;
    const siblings = childrenByParent.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else childrenByParent.set(folder.parentId, [folder.id]);
  }
  const ids: string[] = [];
  const queue = [folderId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    queue.push(...(childrenByParent.get(id) ?? []));
  }
  return ids;
}

/**
 * Depth-first options for pickers: Unfiled is added by the caller, folders come root-first.
 * `excludeFolderId` removes that folder and its whole subtree (e.g. moving a folder into itself).
 */
export function projectFolderOptions(
  folders: readonly ProjectFolder[],
  excludeFolderId?: string | null,
): ProjectFolderOption[] {
  const excluded =
    excludeFolderId && excludeFolderId.length > 0
      ? new Set(projectFolderSubtreeIds(folders, excludeFolderId))
      : null;
  const visible = excluded ? folders.filter((folder) => !excluded.has(folder.id)) : folders;
  const options: ProjectFolderOption[] = [];
  const walk = (nodes: readonly ProjectFolderNode[]) => {
    for (const node of nodes) {
      options.push({ folder: node.folder, depth: node.depth });
      walk(node.children);
    }
  };
  walk(buildProjectFolderTree(visible));
  return options;
}

export function isProjectFolderInSubtree(
  folders: readonly ProjectFolder[],
  folderId: string,
  candidateId: string | null | undefined,
) {
  if (candidateId === null || candidateId === undefined) return false;
  return projectFolderSubtreeIds(folders, folderId).includes(candidateId);
}

export type ProjectFolderNameInvalidReason = "empty" | "too-long" | "unchanged";

export type ProjectFolderNameValidation =
  | { ok: true; name: string }
  | { ok: false; reason: ProjectFolderNameInvalidReason };

/** Mirrors the shared schema (trim, 1..100); rename additionally rejects an unchanged name. */
export function validateProjectFolderName(
  name: string,
  options?: { currentName?: string },
): ProjectFolderNameValidation {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (trimmed.length > PROJECT_FOLDER_NAME_MAX_LENGTH) return { ok: false, reason: "too-long" };
  if (options?.currentName !== undefined && trimmed === options.currentName.trim())
    return { ok: false, reason: "unchanged" };
  return { ok: true, name: trimmed };
}

export type ProjectFolderDialogKind = "create" | "rename" | "delete";

export interface ProjectFolderDialogTarget {
  id: string;
  name: string;
  parentId: string | null;
}

export interface ProjectFolderDialogSnapshot {
  kind: ProjectFolderDialogKind;
  /** Rename/delete target; null for create. */
  target: ProjectFolderDialogTarget | null;
  /** Create parent; null means a root folder. */
  parentId: string | null;
  name: string;
  pending: boolean;
  failed: boolean;
  invalid: ProjectFolderNameInvalidReason | null;
}

export interface ProjectFolderDialogOutcome {
  kind: ProjectFolderDialogKind;
  /** Created/renamed/deleted folder id (create: the new id). */
  folderId: string | null;
  /** Create parent (null root); rename/delete: the target's parent. */
  parentId: string | null;
}

type ProjectFolderDialogAttempt =
  | { kind: "create"; payload: { name: string; parentId: string | null } }
  | { kind: "rename"; payload: { id: string; name: string } }
  | { kind: "delete"; payload: { id: string } };

export interface ProjectFolderDialogDependencies {
  create: (payload: { name: string; parentId: string | null }) => Promise<string>;
  rename: (payload: { id: string; name: string }) => Promise<unknown>;
  remove: (payload: { id: string }) => Promise<unknown>;
  onSubmitted: (outcome: ProjectFolderDialogOutcome) => void;
  notify: () => void;
}

/**
 * Small state machine for create/rename/delete folder dialogs. Failures keep the dialog open and
 * remember the exact payload so retry never re-reads edited input (same target + same payload).
 */
export function createProjectFolderDialogController(deps: ProjectFolderDialogDependencies) {
  let state: ProjectFolderDialogSnapshot | null = null;
  let attempt: ProjectFolderDialogAttempt | null = null;
  const open = (next: ProjectFolderDialogSnapshot) => {
    state = next;
    attempt = null;
    deps.notify();
  };
  const execute = async (nextAttempt: ProjectFolderDialogAttempt) => {
    const current = state;
    if (!current || current.pending) return false;
    attempt = nextAttempt;
    state = { ...current, pending: true, failed: false, invalid: null };
    deps.notify();
    try {
      let outcome: ProjectFolderDialogOutcome;
      switch (nextAttempt.kind) {
        case "create": {
          const folderId = await deps.create(nextAttempt.payload);
          outcome = {
            kind: "create",
            folderId,
            parentId: nextAttempt.payload.parentId,
          };
          break;
        }
        case "rename": {
          await deps.rename(nextAttempt.payload);
          outcome = {
            kind: "rename",
            folderId: nextAttempt.payload.id,
            parentId: current.target?.parentId ?? null,
          };
          break;
        }
        case "delete": {
          await deps.remove(nextAttempt.payload);
          outcome = {
            kind: "delete",
            folderId: nextAttempt.payload.id,
            parentId: current.target?.parentId ?? null,
          };
          break;
        }
      }
      state = null;
      attempt = null;
      deps.onSubmitted(outcome);
      deps.notify();
      return true;
    } catch {
      if (state) state = { ...state, pending: false, failed: true };
      deps.notify();
      return false;
    }
  };
  const submit = async () => {
    if (!state || state.pending) return false;
    if (state.kind === "delete") {
      if (!state.target) return false;
      return execute({ kind: "delete", payload: { id: state.target.id } });
    }
    const validation = validateProjectFolderName(
      state.name,
      state.kind === "rename" && state.target ? { currentName: state.target.name } : undefined,
    );
    if (!validation.ok) {
      state = { ...state, invalid: validation.reason };
      deps.notify();
      return false;
    }
    if (state.kind === "create")
      return execute({
        kind: "create",
        payload: { name: validation.name, parentId: state.parentId },
      });
    if (!state.target) return false;
    return execute({ kind: "rename", payload: { id: state.target.id, name: validation.name } });
  };
  return {
    openCreate(parentId: string | null) {
      open({
        kind: "create",
        target: null,
        parentId,
        name: "",
        pending: false,
        failed: false,
        invalid: null,
      });
    },
    openRename(folder: ProjectFolderDialogTarget) {
      open({
        kind: "rename",
        target: folder,
        parentId: folder.parentId,
        name: folder.name,
        pending: false,
        failed: false,
        invalid: null,
      });
    },
    openDelete(folder: ProjectFolderDialogTarget) {
      open({
        kind: "delete",
        target: folder,
        parentId: folder.parentId,
        name: folder.name,
        pending: false,
        failed: false,
        invalid: null,
      });
    },
    changeName(name: string) {
      if (!state || state.pending) return;
      state = { ...state, name, invalid: null };
      deps.notify();
    },
    cancel() {
      if (!state || state.pending) return;
      state = null;
      attempt = null;
      deps.notify();
    },
    submit,
    /** Retry the exact payload that failed, ignoring later input edits. */
    retry: () => (attempt ? execute(attempt) : Promise.resolve(false)),
    snapshot: () => state,
  };
}

export type ProjectFolderDialogController = ReturnType<typeof createProjectFolderDialogController>;

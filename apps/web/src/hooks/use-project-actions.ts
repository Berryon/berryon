import type { CreateProject } from "@repo/shared";
import { useCallback, useSyncExternalStore } from "react";
import { useCreateProject, useDeleteProject, useUpdateProject } from "@/hooks/use-projects";
import {
  beginProjectAction,
  createProjectAction,
  createProjectActionStore,
  deleteProjectAction,
  failProjectAction,
  getRetryAction,
  moveProjectAction,
  type ProjectAction,
  type ProjectActionState,
  type ProjectActionTarget,
  type ProjectMoveTarget,
  renameProjectAction,
  settleProjectAction,
  validateProjectFolderMove,
  validateProjectName,
} from "@/lib/project-action-state";

const projectActionStore = createProjectActionStore();

export type ProjectActionOutcome =
  | { ok: true; projectId?: string }
  | { ok: false; reason: "invalid" | "pending" | "failed" | "unchanged" };

export interface ProjectActions {
  state: ProjectActionState;
  pending: boolean;
  error: { action: ProjectAction; message: string } | null;
  /** When the current failure was recorded; lets a remounted row reject stale errors. */
  errorAt: number | null;
  createProject: (payload: CreateProject) => Promise<ProjectActionOutcome>;
  renameProject: (target: ProjectActionTarget, name: string) => Promise<ProjectActionOutcome>;
  deleteProject: (target: ProjectActionTarget) => Promise<ProjectActionOutcome>;
  moveProject: (
    target: ProjectMoveTarget,
    targetFolderId: string | null,
  ) => Promise<ProjectActionOutcome>;
  /** Re-runs the last failed action with its original target and payload. */
  retry: () => Promise<ProjectActionOutcome | null>;
  clearError: () => void;
}

/**
 * Shared error/retry state machine for project creation, rename, folder move and delete.
 * Network, auth and cache behavior stays in the existing mutations from use-projects.
 * State lives in a module store because optimistic delete unmounts the owning row.
 */
export function useProjectActions(scope: string): ProjectActions {
  const subscribe = useCallback(
    (listener: () => void) => projectActionStore.subscribe(listener),
    [],
  );
  const getSnapshot = useCallback(() => projectActionStore.get(scope), [scope]);
  const entry = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const state = entry.state;
  const { mutateAsync: createProject } = useCreateProject();
  const { mutateAsync: updateProject } = useUpdateProject();
  const { mutateAsync: deleteProject } = useDeleteProject();

  const execute = useCallback(
    async (action: ProjectAction): Promise<ProjectActionOutcome> => {
      if (projectActionStore.get(scope).state.status === "pending")
        return { ok: false, reason: "pending" };
      projectActionStore.set(scope, beginProjectAction(action));
      try {
        if (action.kind === "create") {
          const project = await createProject(action.payload);
          projectActionStore.set(scope, settleProjectAction());
          return { ok: true, projectId: project.id };
        }
        if (action.kind === "rename") {
          await updateProject({ id: action.target.id, data: { name: action.payload.name } });
          projectActionStore.set(scope, settleProjectAction());
          return { ok: true };
        }
        if (action.kind === "move") {
          await updateProject({
            id: action.target.id,
            data: { folderId: action.payload.folderId },
          });
          projectActionStore.set(scope, settleProjectAction());
          return { ok: true };
        }
        await deleteProject(action.target.id);
        projectActionStore.set(scope, settleProjectAction());
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "projectActionFailed";
        const current = projectActionStore.get(scope).state;
        // A remount may have started another action for this scope; keep its snapshot.
        projectActionStore.set(
          scope,
          failProjectAction(
            current.status === "pending" ? current : beginProjectAction(action),
            message,
          ),
        );
        return { ok: false, reason: "failed" };
      }
    },
    [createProject, deleteProject, scope, updateProject],
  );

  const create = useCallback(
    (payload: CreateProject) => execute(createProjectAction(payload)),
    [execute],
  );

  const rename = useCallback(
    (target: ProjectActionTarget, name: string) => {
      const validation = validateProjectName(name, target.name);
      if (!validation.ok)
        return Promise.resolve<ProjectActionOutcome>({ ok: false, reason: "invalid" });
      return execute(renameProjectAction(target, validation.name));
    },
    [execute],
  );

  const move = useCallback(
    (target: ProjectMoveTarget, targetFolderId: string | null) => {
      const validation = validateProjectFolderMove(target.folderId, targetFolderId);
      if (!validation.ok)
        return Promise.resolve<ProjectActionOutcome>({ ok: false, reason: "unchanged" });
      return execute(moveProjectAction(target, validation.folderId));
    },
    [execute],
  );

  const remove = useCallback(
    (target: ProjectActionTarget) => execute(deleteProjectAction(target)),
    [execute],
  );

  const retry = useCallback(async () => {
    const action = getRetryAction(projectActionStore.get(scope).state);
    if (!action) return null;
    return execute(action);
  }, [execute, scope]);

  const clearError = useCallback(() => {
    if (projectActionStore.get(scope).state.status !== "error") return;
    projectActionStore.set(scope, settleProjectAction());
  }, [scope]);

  return {
    state,
    pending: state.status === "pending",
    error: state.status === "error" ? { action: state.action, message: state.message } : null,
    errorAt: state.status === "error" ? entry.updatedAt : null,
    createProject: create,
    renameProject: rename,
    deleteProject: remove,
    moveProject: move,
    retry,
    clearError,
  };
}

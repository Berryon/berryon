import { i18n } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import type {
  EditVideo,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
  RemoveBackgroundImage,
  UpscaleImage,
} from "@repo/shared";
import { create } from "zustand";

const ACTIVE_STATUSES = new Set<GenerationTaskSummary["status"]>(["queued", "running"]);

// Status transitions that may have changed credits (deduction settled or refund issued).
// We invalidate the user/me query so the credits badge reflects the new balance.
function didSettleCredits(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskSummary,
): boolean {
  const wasActive = prev ? ACTIVE_STATUSES.has(prev.status) : true;
  const isFinal = !ACTIVE_STATUSES.has(next.status);
  return wasActive && isFinal;
}

export interface CanvasGenerationTask extends GenerationTaskSummary {
  shapeIds: string[];
}

interface ShapeBinding {
  taskId: string;
  shapeId: string;
}

interface BrowseResult {
  tasks: GenerationTaskSummary[];
  nextCursor: string | null;
}

interface GenerationTaskStore {
  currentProjectId: string | null;
  tasks: Map<string, CanvasGenerationTask>;
  setProjectId: (projectId: string) => void;
  bindTask: (task: GenerationTaskSummary, shapeId: string) => void;
  syncBindings: (bindings: ShapeBinding[]) => void;
  clearTaskBindings: (taskId: string) => void;
  upsertTasks: (tasks: GenerationTaskSummary[]) => void;
  submitImageTask: (input: GenerateImage) => Promise<GenerationTaskSummary>;
  submitVideoTask: (input: GenerateVideo) => Promise<GenerationTaskSummary>;
  submitVideoEditTask: (input: EditVideo) => Promise<GenerationTaskSummary>;
  submitUpscaleTask: (input: UpscaleImage) => Promise<GenerationTaskSummary>;
  submitBgRemoveTask: (input: RemoveBackgroundImage) => Promise<GenerationTaskSummary>;
  browseProjectTasks: (projectId: string, cursor?: string | null) => Promise<BrowseResult>;
  refreshTasks: (taskIds: string[]) => Promise<GenerationTaskSummary[]>;
  cancelTasks: (taskIds: string[]) => Promise<GenerationTaskSummary[]>;
  retryTasks: (taskIds: string[]) => Promise<GenerationTaskSummary[]>;
}

function toErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function mergeTask(
  existing: CanvasGenerationTask | undefined,
  task: GenerationTaskSummary,
): CanvasGenerationTask {
  return {
    ...task,
    shapeIds: existing?.shapeIds ?? [],
  };
}

// The store's `tasks` Map only holds the current project's tasks by invariant
// (setProjectId clears on switch + upsertTasks has a write guard). Selectors
// do not need to filter by projectId.
export const selectGenerationTasks = (state: GenerationTaskStore) =>
  [...state.tasks.values()].sort((left, right) => {
    const leftActive = ACTIVE_STATUSES.has(left.status);
    const rightActive = ACTIVE_STATUSES.has(right.status);

    if (leftActive !== rightActive) {
      return leftActive ? -1 : 1;
    }

    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
  });

export const selectActiveGenerationCount = (state: GenerationTaskStore) =>
  [...state.tasks.values()].filter((task) => ACTIVE_STATUSES.has(task.status)).length;

export const selectActiveGenerationTaskIds = (state: GenerationTaskStore) =>
  [...state.tasks.values()]
    .filter((task) => ACTIVE_STATUSES.has(task.status))
    .map((task) => task.id);

export const useGenerationTaskStore = create<GenerationTaskStore>()((set, get) => ({
  currentProjectId: null,
  tasks: new Map(),

  setProjectId: (projectId) => {
    set((state) => {
      // No-op when the project doesn't actually change (prevents clearing on re-renders)
      if (state.currentProjectId === projectId) {
        return state;
      }
      // Atomically clear tasks so the store never holds stale data from the previous project
      return { currentProjectId: projectId, tasks: new Map() };
    });
  },

  bindTask: (task, shapeId) => {
    set((state) => {
      const next = new Map(state.tasks);
      const existing = next.get(task.id);
      const shapeIds = existing?.shapeIds ?? [];

      next.set(task.id, {
        ...task,
        shapeIds: shapeIds.includes(shapeId) ? shapeIds : [...shapeIds, shapeId],
      });

      return { tasks: next };
    });
  },

  syncBindings: (bindings) => {
    if (bindings.length === 0) {
      return;
    }

    set((state) => {
      const next = new Map(state.tasks);
      let didChange = false;

      for (const binding of bindings) {
        const task = next.get(binding.taskId);
        if (!task) {
          continue;
        }

        if (task.shapeIds.includes(binding.shapeId)) {
          continue;
        }

        next.set(binding.taskId, {
          ...task,
          shapeIds: [...task.shapeIds, binding.shapeId],
        });
        didChange = true;
      }

      if (!didChange) {
        return state;
      }

      return { tasks: next };
    });
  },

  clearTaskBindings: (taskId) => {
    set((state) => {
      const task = state.tasks.get(taskId);
      if (!task) {
        return state;
      }

      const next = new Map(state.tasks);
      next.set(taskId, { ...task, shapeIds: [] });
      return { tasks: next };
    });
  },

  upsertTasks: (tasks) => {
    if (tasks.length === 0) {
      return;
    }

    let creditsMayHaveChanged = false;

    set((state) => {
      const next = new Map(state.tasks);

      for (const task of tasks) {
        // Write guard: drop tasks that belong to a different project. This
        // protects against stale network responses that resolve after the
        // user has switched projects. When currentProjectId is null (initial
        // load before setProjectId fires) we allow all tasks through.
        if (state.currentProjectId && task.projectId !== state.currentProjectId) {
          console.warn("[generation-task-store] dropped task for non-current project", {
            taskId: task.id,
            taskProjectId: task.projectId,
            currentProjectId: state.currentProjectId,
          });
          continue;
        }
        const existing = next.get(task.id);
        if (didSettleCredits(existing, task)) {
          creditsMayHaveChanged = true;
        }
        next.set(task.id, mergeTask(existing, task));
      }

      return { tasks: next };
    });

    if (creditsMayHaveChanged) {
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    }
  },

  submitImageTask: async (input) => {
    try {
      const response = await api.api["ai-images"].generate.$post({
        json: input,
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:actionBar.generateFailed"));
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.generateFailed")));
    }
  },

  submitVideoTask: async (input) => {
    try {
      const response = await api.api["ai-images"].video.$post({
        json: input,
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:actionBar.generateVideoFailed"));
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.generateVideoFailed")));
    }
  },

  submitVideoEditTask: async (input) => {
    try {
      const response = await api.api["ai-images"]["edit-video"].$post({
        json: input,
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:actionBar.videoEdit.failed"));
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.videoEdit.failed")));
    }
  },

  submitUpscaleTask: async (input) => {
    try {
      const response = await api.api["ai-images"].upscale.$post({ json: input });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:floatingToolbar.upscaleFailed"));
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:floatingToolbar.upscaleFailed")));
    }
  },

  submitBgRemoveTask: async (input) => {
    try {
      const response = await api.api["ai-images"]["remove-background"].$post({ json: input });
      const json = await response.json();

      if (!json.success) {
        throw new Error(
          json.error?.message || i18n.t("canvas:floatingToolbar.removeBackgroundFailed"),
        );
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(
        toErrorMessage(error, i18n.t("canvas:floatingToolbar.removeBackgroundFailed")),
      );
    }
  },

  browseProjectTasks: async (projectId, cursor = null) => {
    try {
      const response = await api.api["generation-tasks"].browse.$post({
        json: { projectId, cursor: cursor ?? null },
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.tasks"));
      }

      const { tasks, nextCursor } = json.data;
      get().upsertTasks(tasks);
      return { tasks, nextCursor };
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.tasks")));
    }
  },

  refreshTasks: async (taskIds) => {
    if (taskIds.length === 0) {
      return [];
    }

    try {
      const response = await api.api["generation-tasks"].status.$post({
        json: { taskIds },
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.tasks"));
      }

      const tasks = json.data.tasks;
      get().upsertTasks(tasks);
      return tasks;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.tasks")));
    }
  },

  cancelTasks: async (taskIds) => {
    if (taskIds.length === 0) {
      return [];
    }

    try {
      const response = await api.api["generation-tasks"].cancel.$post({
        json: { taskIds },
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.taskActions.cancelFailed"));
      }

      const tasks = json.data.tasks;
      get().upsertTasks(tasks);
      return tasks;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.taskActions.cancelFailed")));
    }
  },

  retryTasks: async (taskIds) => {
    if (taskIds.length === 0) {
      return [];
    }

    try {
      const response = await api.api["generation-tasks"].retry.$post({
        json: { taskIds },
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.taskActions.retryFailed"));
      }

      const tasks = json.data.tasks;
      get().upsertTasks(tasks);
      return tasks;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.taskActions.retryFailed")));
    }
  },
}));

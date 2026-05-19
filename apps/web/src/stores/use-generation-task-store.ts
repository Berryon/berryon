import { i18n } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import { shouldRefreshUserCreditsForTaskUpdate } from "@/lib/generation-task-credit-refresh";
import { logHomeGenerationHandoff } from "@/lib/home-generation-handoff-debug";
import { queryClient } from "@/lib/query-client";
import type {
  DecomposeImageRequest,
  EditVideo,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
  RemoveBackgroundImage,
  UpscaleImage,
} from "@repo/shared";
import { create } from "zustand";
import {
  type DecomposeContextEntry,
  finalizeDecomposeTask,
  finalizeFailedDecomposeTask,
} from "./generation-task-finalize";

const ACTIVE_STATUSES = new Set<GenerationTaskSummary["status"]>(["queued", "running"]);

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
  decomposeContext: Map<string, DecomposeContextEntry>;
  setProjectId: (projectId: string) => void;
  bindTask: (task: GenerationTaskSummary, shapeId: string) => void;
  syncBindings: (bindings: ShapeBinding[]) => void;
  clearTaskBindings: (taskId: string) => void;
  upsertTasks: (tasks: GenerationTaskSummary[]) => void;
  setDecomposeContext: (taskId: string, ctx: DecomposeContextEntry) => void;
  clearDecomposeContext: (taskId: string) => void;
  submitImageTask: (input: GenerateImage) => Promise<GenerationTaskSummary>;
  submitVideoTask: (input: GenerateVideo) => Promise<GenerationTaskSummary>;
  submitVideoEditTask: (input: EditVideo) => Promise<GenerationTaskSummary>;
  submitUpscaleTask: (input: UpscaleImage) => Promise<GenerationTaskSummary>;
  submitBgRemoveTask: (input: RemoveBackgroundImage) => Promise<GenerationTaskSummary>;
  submitDecomposeTask: (input: DecomposeImageRequest) => Promise<GenerationTaskSummary>;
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

function justSucceeded(
  prev: GenerationTaskSummary | undefined,
  next: GenerationTaskSummary,
): boolean {
  return next.status === "succeeded" && prev?.status !== "succeeded";
}

function justFailed(prev: GenerationTaskSummary | undefined, next: GenerationTaskSummary): boolean {
  return next.status === "failed" && prev?.status !== "failed";
}

function getTaskOperation(task: GenerationTaskSummary): string | null {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const operation = (payload as { operation?: unknown }).operation;
  return typeof operation === "string" ? operation : null;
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
  decomposeContext: new Map(),

  setProjectId: (projectId) => {
    set((state) => {
      // No-op when the project doesn't actually change (prevents clearing on re-renders)
      if (state.currentProjectId === projectId) {
        return state;
      }
      // Atomically clear tasks so the store never holds stale data from the previous project
      return { currentProjectId: projectId, tasks: new Map(), decomposeContext: new Map() };
    });
  },

  setDecomposeContext: (taskId, ctx) => {
    set((state) => {
      const next = new Map(state.decomposeContext);
      next.set(taskId, ctx);
      return { decomposeContext: next };
    });
  },

  clearDecomposeContext: (taskId) => {
    set((state) => {
      if (!state.decomposeContext.has(taskId)) return state;
      const next = new Map(state.decomposeContext);
      next.delete(taskId);
      return { decomposeContext: next };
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
    // Capture terminal transitions so we can fire side effects exactly once
    // per task (e.g. decompose finalization). We collect inside the setter
    // (where we have both `prev` and `next`) and dispatch after.
    const newlySucceeded: GenerationTaskSummary[] = [];
    const newlyFailed: GenerationTaskSummary[] = [];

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
        if (shouldRefreshUserCreditsForTaskUpdate(existing, task)) {
          creditsMayHaveChanged = true;
        }
        if (justSucceeded(existing, task)) {
          newlySucceeded.push(task);
        }
        if (justFailed(existing, task)) {
          newlyFailed.push(task);
        }
        next.set(task.id, mergeTask(existing, task));
      }

      return { tasks: next };
    });

    if (creditsMayHaveChanged) {
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    }

    if (newlySucceeded.length > 0) {
      const store = get();
      for (const task of newlySucceeded) {
        const op = getTaskOperation(task);
        if (op === "decompose") {
          finalizeDecomposeTask(task, store);
        }
      }
    }

    if (newlyFailed.length > 0) {
      const store = get();
      for (const task of newlyFailed) {
        const op = getTaskOperation(task);
        // Gate on context presence so historical failures replayed by
        // browseProjectTasks on page reload don't re-fire the toast.
        if (op === "decompose" && store.decomposeContext.has(task.id)) {
          finalizeFailedDecomposeTask(task, store);
        }
      }
    }
  },

  submitImageTask: async (input) => {
    try {
      logHomeGenerationHandoff("taskStore.submitImage.request", {
        aspectRatio: input.aspectRatio,
        imageSize: input.imageSize,
        model: input.model,
        numberOfImages: input.numberOfImages,
        projectId: input.projectId,
        referenceCount: input.referenceImages?.length ?? 0,
      });
      const response = await api.api["ai-images"].generate.$post({
        json: input,
      });
      logHomeGenerationHandoff("taskStore.submitImage.response", {
        ok: response.ok,
        projectId: input.projectId,
        status: response.status,
      });
      const json = await response.json();

      if (!json.success) {
        logHomeGenerationHandoff("taskStore.submitImage.apiFailure", {
          code: json.error?.code ?? null,
          message: json.error?.message ?? null,
          projectId: input.projectId,
        });
        throw new Error(json.error?.message || i18n.t("canvas:actionBar.generateFailed"));
      }

      const task = json.data.task;
      logHomeGenerationHandoff("taskStore.submitImage.success", {
        projectId: input.projectId,
        status: task.status,
        taskId: task.id,
      });
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      logHomeGenerationHandoff("taskStore.submitImage.error", {
        error: toErrorMessage(error, i18n.t("canvas:actionBar.generateFailed")),
        projectId: input.projectId,
      });
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.generateFailed")));
    }
  },

  submitVideoTask: async (input) => {
    try {
      logHomeGenerationHandoff("taskStore.submitVideo.request", {
        aspectRatio: input.aspectRatio,
        duration: input.duration,
        inputMode: input.videoInputMode,
        model: input.model,
        projectId: input.projectId,
        referenceCount: input.referenceImages?.length ?? 0,
        resolution: input.resolution ?? null,
      });
      const response = await api.api["ai-images"].video.$post({
        json: input,
      });
      logHomeGenerationHandoff("taskStore.submitVideo.response", {
        ok: response.ok,
        projectId: input.projectId,
        status: response.status,
      });
      const json = await response.json();

      if (!json.success) {
        logHomeGenerationHandoff("taskStore.submitVideo.apiFailure", {
          code: json.error?.code ?? null,
          message: json.error?.message ?? null,
          projectId: input.projectId,
        });
        throw new Error(json.error?.message || i18n.t("canvas:actionBar.generateVideoFailed"));
      }

      const task = json.data.task;
      logHomeGenerationHandoff("taskStore.submitVideo.success", {
        projectId: input.projectId,
        status: task.status,
        taskId: task.id,
      });
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      logHomeGenerationHandoff("taskStore.submitVideo.error", {
        error: toErrorMessage(error, i18n.t("canvas:actionBar.generateVideoFailed")),
        projectId: input.projectId,
      });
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

  submitDecomposeTask: async (input) => {
    try {
      const response = await api.api["ai-images"].decompose.$post({ json: input });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:floatingToolbar.decomposeFailed"));
      }

      const task = json.data.task;
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:floatingToolbar.decomposeFailed")));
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

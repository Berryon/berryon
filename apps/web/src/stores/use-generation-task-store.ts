import type {
  DecomposeImageRequest,
  EditVideo,
  GenerateImage,
  GenerateVideo,
  GenerationTaskSummary,
  RemoveBackgroundImage,
  UpscaleImage,
  VectorizeImage,
} from "@repo/shared";
import { toast } from "sonner";
import { create } from "zustand";
import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { isApiKeyError } from "@/lib/api-keys";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";
import {
  getAgentDecomposition,
  hasAppliedDecomposeTask,
  prepareAgentDecomposition,
} from "@/lib/decompose-canvas-task";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import { shouldRefreshUserCreditsForTaskUpdate } from "@/lib/generation-task-credit-refresh";
import { restoreRetriedTaskToCanvas } from "@/lib/generation-task-retry-canvas";
import {
  submitBackgroundRemovalTask,
  submitDecomposeTask,
  submitImageTask,
  submitUpscaleTask,
  submitVectorizeTask,
  submitVideoEditTask,
  submitVideoTask,
} from "@/lib/generation-task-submissions";
import { trackGenerationCompleted } from "@/lib/product-analytics";
import { queryClient } from "@/lib/query-client";
import {
  type DecomposeContextEntry,
  finalizeDecomposeTask,
  finalizeFailedDecomposeTask,
} from "./generation-task-finalize";
import {
  type CanvasGenerationTask,
  type GenerationTaskStoreUpdate,
  getTaskOperation,
  justFailed,
  justSucceeded,
  mergeTask,
  shouldIncludeTaskPayload,
  shouldPollGenerationTask,
  toGenerationTaskErrorMessage as toErrorMessage,
} from "./generation-task-store-utils";
import { useAgentStore } from "./use-agent-store";

export type { CanvasGenerationTask } from "./generation-task-store-utils";

const ACTIVE_STATUSES = new Set<GenerationTaskSummary["status"]>(["queued", "running"]);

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
  upsertTasks: (tasks: GenerationTaskStoreUpdate[]) => void;
  setDecomposeContext: (taskId: string, ctx: DecomposeContextEntry) => void;
  clearDecomposeContext: (taskId: string) => void;
  submitImageTask: (
    input: GenerateImage,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitVideoTask: (
    input: GenerateVideo,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitVideoEditTask: (
    input: EditVideo,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitUpscaleTask: (
    input: UpscaleImage,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitBgRemoveTask: (
    input: RemoveBackgroundImage,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitVectorizeTask: (
    input: VectorizeImage,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  submitDecomposeTask: (
    input: DecomposeImageRequest,
    approvedMicroUsd?: number,
  ) => Promise<GenerationTaskSummary>;
  browseProjectTasks: (
    projectId: string,
    cursor?: string | null,
    options?: {
      orderBy?: "updatedAt" | "createdAt";
      directGenerationsOnly?: boolean;
      unappliedAgentDecompositions?: boolean;
    },
  ) => Promise<BrowseResult>;
  refreshTasks: (
    taskIds: string[],
    options?: { includePayload?: boolean },
  ) => Promise<GenerationTaskStoreUpdate[]>;
  cancelTasks: (taskIds: string[]) => Promise<GenerationTaskSummary[]>;
  retryingTaskIds: Set<string>;
  retryTasks: (taskIds: string[]) => Promise<GenerationTaskSummary[]>;
  deleteTasks: (taskIds: string[]) => Promise<string[]>;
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

export const selectPollableGenerationTaskIds = (state: GenerationTaskStore) =>
  [...state.tasks.values()].filter((task) => shouldPollGenerationTask(task)).map((task) => task.id);

export const useGenerationTaskStore = create<GenerationTaskStore>()((set, get) => ({
  currentProjectId: null,
  retryingTaskIds: new Set(),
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

  deleteTasks: async (taskIds) => {
    if (taskIds.length === 0) {
      return [];
    }

    try {
      const response = await api.api["generation-tasks"].delete.$post({
        json: { taskIds },
      });
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.taskActions.deleteFailed"));
      }

      const deletedTaskIds = json.data.taskIds;
      if (deletedTaskIds.length > 0) {
        set((state) => {
          const nextTasks = new Map(state.tasks);
          const nextDecomposeContext = new Map(state.decomposeContext);

          for (const taskId of deletedTaskIds) {
            nextTasks.delete(taskId);
            nextDecomposeContext.delete(taskId);
          }

          return {
            tasks: nextTasks,
            decomposeContext: nextDecomposeContext,
          };
        });
      }

      return deletedTaskIds;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.taskActions.deleteFailed")));
    }
  },

  upsertTasks: (tasks) => {
    if (tasks.length === 0) {
      return;
    }

    let creditsMayHaveChanged = false; // Dispatch terminal side effects after the state update.
    const newlySucceeded: CanvasGenerationTask[] = [];
    const observedCompletions: CanvasGenerationTask[] = [];
    const newlyFailed: CanvasGenerationTask[] = [];

    set((state) => {
      let next = state.tasks;

      for (const task of tasks) {
        // Drop stale responses from another project; allow all before a project is selected.
        if (state.currentProjectId && task.projectId !== state.currentProjectId) {
          console.warn("[generation-task-store] dropped task for non-current project", {
            taskId: task.id,
            taskProjectId: task.projectId,
            currentProjectId: state.currentProjectId,
          });
          continue;
        }
        const existing = next.get(task.id);
        const mergedTask = mergeTask(existing, task);
        if (!mergedTask) {
          continue;
        }
        if (mergedTask === existing) {
          continue;
        }
        if (shouldRefreshUserCreditsForTaskUpdate(existing, mergedTask)) {
          creditsMayHaveChanged = true;
        }
        if (justSucceeded(existing, mergedTask)) {
          newlySucceeded.push(mergedTask);
          // Historical snapshots still restore canvas results, but are not new completions.
          if (existing) observedCompletions.push(mergedTask);
        }
        if (justFailed(existing, mergedTask)) {
          newlyFailed.push(mergedTask);
        }
        if (next === state.tasks) {
          next = new Map(state.tasks);
        }
        next.set(task.id, mergedTask);
      }

      return next === state.tasks ? state : { tasks: next };
    });

    if (creditsMayHaveChanged) {
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    }

    for (const task of observedCompletions) {
      trackGenerationCompleted({ task, operation: getTaskOperation(task) });
    }

    if (newlySucceeded.length > 0) {
      const store = get();
      for (const task of newlySucceeded) {
        const op = getTaskOperation(task);
        if (op === "decompose" || store.decomposeContext.has(task.id)) {
          if (!getAgentDecomposition(task)) finalizeDecomposeTask(task, store);
        }
      }
    }

    if (newlyFailed.length > 0) {
      const store = get();
      for (const task of newlyFailed) {
        // Gate on context presence so historical failures replayed by
        // browseProjectTasks on page reload don't re-fire the toast.
        if (store.decomposeContext.has(task.id)) {
          finalizeFailedDecomposeTask(task, store);
        }
      }
    }
  },

  submitImageTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitImageTask(
        input,
        undefined,
        approvedMicroUsd === undefined ? undefined : { approvedMicroUsd },
      );
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      if (isApiKeyError(error)) throw error;
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.generateFailed")));
    }
  },

  submitVideoTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitVideoTask(
        input,
        undefined,
        approvedMicroUsd === undefined ? undefined : { approvedMicroUsd },
      );
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      if (isApiKeyError(error)) throw error;
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.generateVideoFailed")));
    }
  },

  submitVideoEditTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitVideoEditTask(input, undefined, approvedMicroUsd);
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:actionBar.videoEdit.failed")));
    }
  },

  submitUpscaleTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitUpscaleTask(input, undefined, approvedMicroUsd);
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:floatingToolbar.upscaleFailed")));
    }
  },

  submitBgRemoveTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitBackgroundRemovalTask(input, undefined, approvedMicroUsd);
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(
        toErrorMessage(error, i18n.t("canvas:floatingToolbar.removeBackgroundFailed")),
      );
    }
  },

  submitVectorizeTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitVectorizeTask(input, undefined, approvedMicroUsd);
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:floatingToolbar.vectorizeFailed")));
    }
  },

  submitDecomposeTask: async (input, approvedMicroUsd) => {
    try {
      const task = await submitDecomposeTask(input, undefined, approvedMicroUsd);
      get().upsertTasks([task]);
      return task;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:floatingToolbar.decomposeFailed")));
    }
  },

  browseProjectTasks: async (projectId, cursor = null, options = {}) => {
    try {
      const response = await api.api["generation-tasks"].browse.$post({
        json: {
          projectId,
          cursor: cursor ?? null,
          orderBy: options.orderBy ?? "updatedAt",
          directGenerationsOnly: options.directGenerationsOnly ?? false,
          ...(options.unappliedAgentDecompositions
            ? { unappliedAgentDecompositions: true, size: 50 }
            : {}),
        },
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

  refreshTasks: async (taskIds, options = {}) => {
    if (taskIds.length === 0) {
      return [];
    }
    try {
      const includePayload = shouldIncludeTaskPayload(get().tasks, taskIds, options.includePayload);
      const response = await api.api["generation-tasks"].status.$post({
        json: { taskIds, includePayload },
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

    if (taskIds.some((id) => get().retryingTaskIds.has(id))) {
      throw new Error(i18n.t("canvas:rail.taskCenter.retryRequested"));
    }
    const projectId = get().currentProjectId;
    const editor = useAgentStore.getState().editorRef;
    set((state) => ({ retryingTaskIds: new Set([...state.retryingTaskIds, ...taskIds]) }));
    try {
      const body = { requestId: crypto.randomUUID(), taskIds };
      const response = await submitGenerationCommand((headers) =>
        api.api["generation-tasks"].retry.$post({ json: body }, { headers }),
      );
      const json = await response.json();

      if (!json.success) {
        throw new Error(json.error?.message || i18n.t("canvas:rail.taskActions.retryFailed"));
      }

      const tasks = json.data.tasks;
      if (tasks.length === 0) throw new Error(i18n.t("canvas:rail.taskActions.retryFailed"));
      // A response for a canvas we have left must not update the newly opened project.
      if (get().currentProjectId !== projectId) return tasks;
      get().upsertTasks(tasks);
      for (const task of tasks) {
        if (!task.retryOfTaskId) continue;
        useAgentStore.getState().updateGenerationTaskByTaskId(task.retryOfTaskId, {
          taskId: task.id,
          status: task.status,
          error: undefined,
          results: undefined,
        });
      }
      if (editor && useAgentStore.getState().editorRef === editor) {
        try {
          for (const task of tasks) {
            if (task.projectId !== projectId) continue;
            if (getTaskOperation(task) === "decompose") {
              const origin = getAgentDecomposition(task);
              const store = get();
              if (
                origin &&
                !store.decomposeContext.has(task.id) &&
                !hasAppliedDecomposeTask(editor, task.id) &&
                task.status !== "failed" &&
                task.status !== "cancelled"
              ) {
                store.setDecomposeContext(
                  task.id,
                  prepareAgentDecomposition(
                    editor,
                    task.id,
                    origin.sourceShapeId,
                    task.status !== "succeeded",
                  ),
                );
              }
              continue;
            }
            const shapeIds = restoreRetriedTaskToCanvas(editor, task);
            for (const shapeId of shapeIds) get().bindTask(task, shapeId);
          }
          await requestCanvasSaveAndWait();
        } catch (error) {
          // The paid task was accepted. Do not turn a placement failure into another submission.
          console.error("Failed to restore retry placeholders", error);
          toast.error(i18n.t("canvas:errors.generationCanvasFailed"));
        }
      }
      return tasks;
    } catch (error) {
      throw new Error(toErrorMessage(error, i18n.t("canvas:rail.taskActions.retryFailed")));
    } finally {
      set((state) => ({
        retryingTaskIds: new Set([...state.retryingTaskIds].filter((id) => !taskIds.includes(id))),
      }));
    }
  },
}));

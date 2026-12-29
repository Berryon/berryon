import { statusGenerationTasksSchema } from "@repo/shared";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShapeId, useEditor } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { postCanvasActionAck } from "@/lib/agent/agent-action-ack";
import { getApiKeyNeed, showApiKeyToast } from "@/lib/api-keys";
import { requestCanvasSave, requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { getAgentDecomposition } from "@/lib/decompose-canvas-task";
import { collectDecomposeRecovery } from "@/lib/decompose-recovery";
import { buildCanvasMetaFromTaskResult } from "@/lib/generation-task-canvas-meta";
import {
  type RemovedPlaceholderGeometry,
  readPlaceholderGeometry,
  restoreLateResultToCanvas,
} from "@/lib/generation-task-retry-canvas";
import type { ImageMeta } from "@/lib/image-assets";
import {
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
import { isProjectRealtimeConnected, subscribeProjectRealtime } from "@/lib/project-realtime";
import { updatePlaceholderWithSvg } from "@/lib/svg/materialize-svg-placeholder";
import {
  finalizeDecomposeTask,
  finalizeFailedDecomposeTask,
} from "@/stores/generation-task-finalize";
import { shouldPollGenerationTask } from "@/stores/generation-task-store-utils";
import { useAgentStore } from "@/stores/use-agent-store";
import {
  selectGenerationTasks,
  selectPollableGenerationTaskIds,
  useGenerationTaskStore,
} from "@/stores/use-generation-task-store";
import { getGenerationTaskErrorMessage } from "./generation-task-panel-utils";
import {
  collectPendingGenerationBindings,
  findResolvedGenerationShapeId,
  getGenerationTaskAgentOrigin,
  getGenerationTaskPollDelayMs,
  getGenerationTaskResolutionToasts,
  getResultForBinding,
  isLateRecoveredTask,
} from "./generation-task-sync-utils";
import { useAgentDecompositionRecovery } from "./use-agent-decomposition-recovery";

const STATUS_BATCH_SIZE = 100;

export function GenerationTaskSync({ projectId }: { projectId: string }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const pollableTaskIds = useGenerationTaskStore(useShallow(selectPollableGenerationTaskIds));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const clearTaskBindings = useGenerationTaskStore((state) => state.clearTaskBindings);
  const decomposeContext = useGenerationTaskStore((state) => state.decomposeContext);
  const chatHistoryLength = useAgentStore((state) => state.chatHistory.length);
  const previousTaskStatusesRef = useRef(new Map<string, (typeof tasks)[number]["status"]>());
  const consecutiveFailuresRef = useRef(0);
  const recoveryRef = useRef({ projectId, requested: new Set<string>(), needsRetry: false });
  const resolvingTaskIdsRef = useRef(new Set<string>());
  // Where each timed-out placeholder sat, so a late result can return to the same slot.
  const removedPlaceholdersRef = useRef(new Map<string, Map<number, RemovedPlaceholderGeometry>>());
  // Late results we put back on the canvas; announced (and not re-acked) once they are saved.
  const lateRecoveredMessagesRef = useRef(new Map<string, string>());
  useAgentDecompositionRecovery(editor, projectId);
  const chatTaskIds = useAgentStore(
    useShallow((state) => [
      ...new Set(
        state.chatHistory.flatMap((message) =>
          message.segments.flatMap((segment) =>
            segment.type === "generation_task" ? [segment.taskId] : [],
          ),
        ),
      ),
    ]),
  );

  useEffect(() => {
    void browseProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, browseProjectTasks]);

  // Realtime SSE push: immediately refresh any generation task whose status transitions on the backend.
  useEffect(() => {
    if (!projectId) return;
    return subscribeProjectRealtime(projectId, (event) => {
      if (event.kind !== "generation_task") return;
      void refreshTasks([event.taskId]).catch(console.error);
    });
  }, [projectId, refreshTasks]);

  useEffect(() => {
    if (pollableTaskIds.length === 0) {
      return;
    }

    consecutiveFailuresRef.current = 0;
    let isCancelled = false;
    let timer: number | undefined;
    let isPolling = false;

    const poll = async () => {
      if (isCancelled || isPolling) return;
      const store = useGenerationTaskStore.getState();
      const pollableTasks = pollableTaskIds.flatMap((taskId) => {
        const task = store.tasks.get(taskId);
        return task && shouldPollGenerationTask(task) ? [task] : [];
      });
      if (pollableTasks.length === 0) return;
      const hasActiveTasks = pollableTasks.some(
        (task) => task.status === "queued" || task.status === "running",
      );
      isPolling = true;
      try {
        for (let offset = 0; offset < pollableTasks.length; offset += STATUS_BATCH_SIZE) {
          if (isCancelled) break;
          await refreshTasks(
            pollableTasks.slice(offset, offset + STATUS_BATCH_SIZE).map((task) => task.id),
          );
        }
        consecutiveFailuresRef.current = 0;
      } catch (error) {
        consecutiveFailuresRef.current += 1;
        console.error(
          `Failed to refresh generation tasks (${consecutiveFailuresRef.current} consecutive failures)`,
          error,
        );
      } finally {
        isPolling = false;
        if (!isCancelled) {
          const baseDelay = getGenerationTaskPollDelayMs(
            consecutiveFailuresRef.current,
            hasActiveTasks,
          );
          // When cross-process SSE push is verified live, stretch safety-net polling to 6s
          // (conservative bound if a notification is ever missed; normal cadence when degraded).
          const delay =
            consecutiveFailuresRef.current === 0 && isProjectRealtimeConnected(projectId)
              ? Math.max(baseDelay, 6_000)
              : baseDelay;
          timer = window.setTimeout(() => void poll(), delay);
        }
      }
    };

    const pollOnFocus = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      void poll();
    };

    void poll();
    window.addEventListener("focus", pollOnFocus);

    return () => {
      isCancelled = true;
      window.removeEventListener("focus", pollOnFocus);
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [pollableTaskIds, projectId, refreshTasks]);

  useEffect(() => {
    if (recoveryRef.current.projectId !== projectId) {
      recoveryRef.current = { projectId, requested: new Set(), needsRetry: false };
    }
    const recovery = recoveryRef.current;
    const { requested } = recovery;
    const recover = (includeChat: boolean) => {
      const store = useGenerationTaskStore.getState();
      if (store.currentProjectId !== projectId) return;
      const missing: string[] = [];
      const collect = (taskId: string) => {
        if (store.tasks.has(taskId) || requested.has(taskId)) return;
        if (!statusGenerationTasksSchema.shape.taskIds.element.safeParse(taskId).success) return;
        requested.add(taskId);
        missing.push(taskId);
      };
      const shapes = editor.getCurrentPageShapes();
      for (const binding of collectPendingGenerationBindings(shapes)) collect(binding.taskId);
      for (const context of collectDecomposeRecovery(shapes)) {
        const existing = store.decomposeContext.get(context.taskId);
        if (existing?.placeholderShapeId !== context.placeholderShapeId) {
          store.setDecomposeContext(context.taskId, context);
        }
        collect(context.taskId);
      }
      if (includeChat) {
        recovery.needsRetry = false;
        chatTaskIds.forEach(collect);
      }

      for (let offset = 0; offset < missing.length; offset += STATUS_BATCH_SIZE) {
        const batch = missing.slice(offset, offset + STATUS_BATCH_SIZE);
        void refreshTasks(batch, { includePayload: true }).catch((error) => {
          recovery.needsRetry = true;
          for (const taskId of batch) requested.delete(taskId);
          console.error("Failed to recover generation tasks", error);
        });
      }
    };
    const resume = () => {
      if (recovery.needsRetry) recover(true);
    };
    recover(true);
    const unsubscribe = editor.store.listen(() => recover(false), { scope: "document" });
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    return () => {
      unsubscribe();
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
    };
  }, [chatTaskIds, editor, projectId, refreshTasks]);

  useEffect(() => {
    const store = useGenerationTaskStore.getState();
    if (store.currentProjectId !== projectId) return;
    for (const task of tasks) {
      if (task.projectId !== projectId) continue;
      if (!decomposeContext.has(task.id)) continue;
      if (task.status === "succeeded" && !getAgentDecomposition(task))
        finalizeDecomposeTask(task, store, editor);
      if (task.status === "failed" || task.status === "cancelled")
        finalizeFailedDecomposeTask(task, store, editor);
    }
  }, [decomposeContext, editor, projectId, tasks]);

  useEffect(() => {
    const shouldBridgeAgentTasks = chatHistoryLength > 0;
    const toasts = getGenerationTaskResolutionToasts(tasks, previousTaskStatusesRef.current, {
      imageReady: t("rail.taskResults.imageReady"),
      videoReady: t("rail.taskResults.videoReady"),
      cancelled: t("rail.taskResults.cancelled"),
      imageFailed: t("rail.taskResults.imageFailed"),
      videoFailed: t("rail.taskResults.videoFailed"),
      contentPolicy: t("errors.generation.contentPolicy"),
      outputPolicy: t("errors.generation.outputPolicy"),
      deliveryTimeout: t("rail.deliveryTimeout"),
      recoveredResult: t("rail.taskResults.recovered"),
    });

    // A timed-out task that later succeeded: put its results back on the canvas as normal
    // outputs. This runs before the resolve pass below, which fills the restored placeholders.
    const lateRecoveredTaskIds = new Set<string>();
    for (const task of tasks) {
      if (task.projectId !== projectId) continue;
      if (!isLateRecoveredTask(task, previousTaskStatusesRef.current.get(task.id))) continue;
      lateRecoveredTaskIds.add(task.id);
      try {
        const restored = restoreLateResultToCanvas(
          editor,
          task,
          removedPlaceholdersRef.current.get(task.id),
        );
        if (restored.length > 0) {
          lateRecoveredMessagesRef.current.set(task.id, t("rail.taskResults.recovered"));
          requestCanvasSave();
        }
      } catch (error) {
        console.error("Failed to restore late generation result", error);
        toast.error(t("errors.generationCanvasFailed"), { id: `generation-canvas:${task.id}` });
      }
      removedPlaceholdersRef.current.delete(task.id);
    }

    for (const item of toasts) {
      // Late results are announced after they are saved on the canvas.
      if (lateRecoveredTaskIds.has(item.taskId)) continue;
      if (item.status === "failed") {
        const need = getApiKeyNeed(tasks.find((task) => task.id === item.taskId)?.errorCode);
        if (need) showApiKeyToast(need);
        else toast.error(item.message);
        continue;
      }

      toast.success(item.message);
    }

    // Bridge task completion to chat status cards. Matches by taskId so only
    // tasks that already have a chat segment (agent or direct generation) update.
    for (const task of tasks) {
      if (!shouldBridgeAgentTasks) continue;

      if (task.status === "succeeded") {
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          results: task.results ?? undefined,
          error: undefined,
          errorCode: undefined,
        });
      } else if (task.status === "failed") {
        const errorMessage = getGenerationTaskErrorMessage(task, {
          contentPolicy: t("errors.generation.contentPolicy"),
          outputPolicy: t("errors.generation.outputPolicy"),
          deliveryTimeout: t("rail.deliveryTimeout"),
          cancelled: t("rail.taskResults.cancelled"),
          failed: t("errors.generation.failed"),
        });
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          errorCode: task.errorCode ?? undefined,
          error: errorMessage || t("errors.generation.failed"),
        });
      } else if (
        task.status === "awaiting_submission" ||
        task.status === "cancelled" ||
        task.status === "running" ||
        task.status === "queued"
      ) {
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          error: undefined,
          errorCode: undefined,
        });
      }
    }

    previousTaskStatusesRef.current = new Map(tasks.map((task) => [task.id, task.status]));
  }, [chatHistoryLength, editor, projectId, t, tasks]);

  useEffect(() => {
    const ownedTaskIds = new Set<string>();
    const resolveTasks = async () => {
      if (useGenerationTaskStore.getState().currentProjectId !== projectId) return;
      const canvasChanges: Array<{
        task: (typeof tasks)[number];
        action: "update" | "delete";
        shapeIds: string[];
      }> = [];
      const resolvedTaskIds = new Set<string>();
      const pendingBindings = collectPendingGenerationBindings(editor.getCurrentPageShapes());
      const bindingsByTaskId = new Map<string, typeof pendingBindings>();

      for (const binding of pendingBindings) {
        const existing = bindingsByTaskId.get(binding.taskId);
        if (existing) {
          existing.push(binding);
        } else {
          bindingsByTaskId.set(binding.taskId, [binding]);
        }
      }

      for (const task of tasks) {
        const bindings = bindingsByTaskId.get(task.id);
        if (resolvingTaskIdsRef.current.has(task.id) || !bindings || bindings.length === 0) {
          continue;
        }

        if (task.status === "failed" || task.status === "cancelled") {
          resolvingTaskIdsRef.current.add(task.id);
          ownedTaskIds.add(task.id);
          if (task.status === "failed") {
            const geometry = new Map<number, RemovedPlaceholderGeometry>();
            for (const binding of bindings) {
              const bounds = readPlaceholderGeometry(editor, binding.shapeId);
              if (bounds) geometry.set(binding.outputIndex, bounds);
            }
            if (geometry.size > 0) removedPlaceholdersRef.current.set(task.id, geometry);
          }
          for (const binding of bindings) {
            removePlaceholderShape(editor, binding.shapeId);
          }
          canvasChanges.push({
            task,
            action: "delete",
            shapeIds: bindings.map((binding) => binding.shapeId),
          });
          resolvedTaskIds.add(task.id);
          continue;
        }

        if (task.status !== "succeeded" || !task.results || task.results.length === 0) {
          continue;
        }

        resolvingTaskIdsRef.current.add(task.id);
        ownedTaskIds.add(task.id);
        const updatedShapeIds: string[] = [];
        const deletedShapeIds: string[] = [];
        for (const binding of bindings) {
          const result = getResultForBinding(task, binding);
          if (!result) {
            removePlaceholderShape(editor, binding.shapeId);
            deletedShapeIds.push(binding.shapeId);
            continue;
          }

          const shape = editor.getShape(binding.shapeId as TLShapeId);
          const currentMeta = shape?.meta as ImageMeta | undefined;
          const taskResult = task.results[binding.outputIndex];
          const resolvedMeta = taskResult
            ? buildCanvasMetaFromTaskResult(task, {
                result: taskResult,
                outputIndex: binding.outputIndex,
                name: currentMeta?.name ?? "",
                userPrompt: currentMeta?.prompt,
              })
            : undefined;

          if (result.kind === "image") {
            const knownDimensions =
              taskResult?.width && taskResult.height
                ? { width: taskResult.width, height: taskResult.height }
                : undefined;
            const isSvgResult =
              taskResult?.mimeType === "image/svg+xml" || /\.svg(?:$|[?#])/i.test(result.resultUrl);
            if (isSvgResult) {
              await updatePlaceholderWithSvg(
                editor,
                binding.shapeId,
                result.resultUrl,
                result.mediaId,
                resolvedMeta,
                knownDimensions,
              );
            } else {
              await updatePlaceholderWithImage(
                editor,
                binding.shapeId,
                result.resultUrl,
                result.mediaId,
                resolvedMeta,
                knownDimensions,
              );
            }
          } else {
            const videoDimensions =
              taskResult?.width && taskResult?.height
                ? { width: taskResult.width, height: taskResult.height }
                : undefined;
            updatePlaceholderWithVideo(
              editor,
              binding.shapeId,
              result.resultUrl,
              result.mediaId,
              resolvedMeta,
              videoDimensions,
            );
          }
          const resolvedShapeId = findResolvedGenerationShapeId(
            editor.getCurrentPageShapes(),
            binding,
          );
          if (resolvedShapeId) updatedShapeIds.push(resolvedShapeId);
        }

        if (updatedShapeIds.length > 0) {
          canvasChanges.push({ task, action: "update", shapeIds: updatedShapeIds });
        }
        if (deletedShapeIds.length > 0) {
          canvasChanges.push({ task, action: "delete", shapeIds: deletedShapeIds });
        }
        resolvedTaskIds.add(task.id);
      }

      if (canvasChanges.length === 0) return;

      await requestCanvasSaveAndWait();
      if (useGenerationTaskStore.getState().currentProjectId !== projectId) return;
      for (const change of canvasChanges) {
        if (change.action === "update") {
          toast.success(
            lateRecoveredMessagesRef.current.get(change.task.id) ??
              t(
                change.task.type === "image_generate"
                  ? "rail.taskResults.imageReady"
                  : "rail.taskResults.videoReady",
              ),
            {
              id: `generation-canvas:${change.task.id}`,
            },
          );
        }
      }
      for (const taskId of resolvedTaskIds) {
        clearTaskBindings(taskId);
      }

      for (const change of canvasChanges) {
        // The Agent run is long over; its tool call was already acknowledged when the task failed.
        if (lateRecoveredMessagesRef.current.has(change.task.id)) continue;
        const origin = getGenerationTaskAgentOrigin(change.task);
        if (!origin) continue;

        await postCanvasActionAck({
          runId: origin.runId,
          projectId,
          toolCallId: origin.toolCallId,
          success: true,
          canvasChange: {
            action: change.action,
            shapeIds: change.shapeIds,
            taskId: change.task.id,
          },
        });
      }
      for (const change of canvasChanges) lateRecoveredMessagesRef.current.delete(change.task.id);
    };

    void resolveTasks()
      .catch((error) => {
        console.error("Failed to persist generation results on canvas", error);
        if (useGenerationTaskStore.getState().currentProjectId === projectId) {
          toast.error(t("errors.generationCanvasFailed"), { id: `generation-canvas:${projectId}` });
        }
      })
      .finally(() => {
        for (const taskId of ownedTaskIds) resolvingTaskIdsRef.current.delete(taskId);
      });
  }, [clearTaskBindings, editor, projectId, t, tasks]);

  return null;
}

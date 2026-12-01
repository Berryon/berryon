import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isEqual, type TLShapeId, useComputed, useEditor, useValue } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import {
  bindBoardSlot,
  collectUnboundBoardSlots,
  keepEmptyBoardSlot,
} from "@/lib/agent/action-executor/brand-board";
import { postCanvasActionAck } from "@/lib/agent/agent-action-ack";
import { requestCanvasSave, requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { getAgentDecomposition } from "@/lib/decompose-canvas-task";
import { collectDecomposeRecovery } from "@/lib/decompose-recovery";
import { readGenerationBinding } from "@/lib/generation-binding";
import { buildCanvasMetaFromTaskResult } from "@/lib/generation-task-canvas-meta";
import type { ImageMeta } from "@/lib/image-assets";
import {
  removePlaceholderShape,
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets";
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
} from "./generation-task-sync-utils";
import { useAgentDecompositionRecovery } from "./use-agent-decomposition-recovery";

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
  const resolvingTaskIdsRef = useRef(new Set<string>());
  useAgentDecompositionRecovery(editor, projectId);
  const pageId = useValue("generation page", () => editor.getCurrentPageId(), [editor]);
  const pendingBindings = useValue(
    useComputed(
      "pending generation slots",
      () => collectPendingGenerationBindings(editor.getCurrentPageShapes()),
      { isEqual },
      [editor],
    ),
  );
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
    const missing = chatTaskIds.filter((id) => !useGenerationTaskStore.getState().tasks.has(id));
    if (missing.length > 0)
      void refreshTasks(missing, { includePayload: true }).catch(console.error);
  }, [chatTaskIds, refreshTasks]);

  useEffect(() => {
    void browseProjectTasks(projectId).catch((error) => {
      console.error("Failed to recover generation tasks", error);
    });
  }, [projectId, browseProjectTasks]);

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
        for (let offset = 0; offset < pollableTasks.length; offset += 100) {
          if (isCancelled) break;
          await refreshTasks(pollableTasks.slice(offset, offset + 100).map((task) => task.id));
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
          timer = window.setTimeout(
            () => void poll(),
            getGenerationTaskPollDelayMs(consecutiveFailuresRef.current, hasActiveTasks),
          );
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
  }, [pollableTaskIds, refreshTasks]);

  useEffect(() => {
    const requestedTaskIds = new Set<string>();
    const recover = () => {
      const store = useGenerationTaskStore.getState();
      if (store.currentProjectId !== projectId || editor.getCurrentPageId() !== pageId) return;
      const shapes = editor.getCurrentPageShapes();
      let repaired = false;
      for (const slot of collectUnboundBoardSlots(editor)) {
        if (store.tasks.get(slot.taskId)?.projectId === projectId) {
          repaired = bindBoardSlot(editor, slot.boardId, slot.slotId, slot.taskId) || repaired;
        } else if (!requestedTaskIds.has(slot.taskId)) {
          requestedTaskIds.add(slot.taskId);
          void refreshTasks([slot.taskId], { includePayload: true }).catch((error) => {
            requestedTaskIds.delete(slot.taskId);
            console.error("Failed to recover brand board slot", error);
          });
        }
      }
      if (repaired) requestCanvasSave();
      for (const binding of collectPendingGenerationBindings(shapes)) {
        if (!store.tasks.has(binding.taskId) && !requestedTaskIds.has(binding.taskId)) {
          requestedTaskIds.add(binding.taskId);
          void refreshTasks([binding.taskId], { includePayload: true }).catch((error) => {
            requestedTaskIds.delete(binding.taskId);
            console.error("Failed to recover bound generation task", error);
          });
        }
      }
      for (const context of collectDecomposeRecovery(shapes)) {
        const existing = store.decomposeContext.get(context.taskId);
        if (existing?.placeholderShapeId !== context.placeholderShapeId) {
          store.setDecomposeContext(context.taskId, context);
        }
        if (!store.tasks.has(context.taskId) && !requestedTaskIds.has(context.taskId)) {
          requestedTaskIds.add(context.taskId);
          void refreshTasks([context.taskId], { includePayload: true }).catch((error) => {
            requestedTaskIds.delete(context.taskId);
            console.error("Failed to recover decompose task", error);
          });
        }
      }
    };
    recover();
    const unlisten = editor.store.listen(recover, { scope: "document" });
    const unsubscribe = useGenerationTaskStore.subscribe((next, previous) => {
      if (next.tasks !== previous.tasks || next.currentProjectId !== previous.currentProjectId)
        recover();
    });
    return () => {
      unlisten();
      unsubscribe();
    };
  }, [editor, projectId, refreshTasks, pageId]);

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

    for (const item of toasts) {
      if (item.status === "failed") {
        toast.error(item.message);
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
        });
      } else if (task.status === "failed") {
        const errorMessage = getGenerationTaskErrorMessage(task, {
          contentPolicy: t("errors.generation.contentPolicy"),
          outputPolicy: t("errors.generation.outputPolicy"),
          deliveryTimeout: t("rail.deliveryTimeout"),
        });
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
          error: errorMessage || t("rail.taskResults.imageFailed"),
        });
      } else if (
        task.status === "awaiting_submission" ||
        task.status === "cancelled" ||
        task.status === "running" ||
        task.status === "queued"
      ) {
        useAgentStore.getState().updateGenerationTaskByTaskId(task.id, {
          status: task.status,
        });
      }
    }

    previousTaskStatusesRef.current = new Map(tasks.map((task) => [task.id, task.status]));
  }, [chatHistoryLength, t, tasks]);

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
          const emptied = [];
          const removed = [];
          for (const binding of bindings) {
            if (keepEmptyBoardSlot(editor, binding.shapeId as TLShapeId, task.id, task.status)) {
              emptied.push(binding.shapeId);
            } else {
              removePlaceholderShape(editor, binding.shapeId);
              removed.push(binding.shapeId);
            }
          }
          if (emptied.length) canvasChanges.push({ task, action: "update", shapeIds: emptied });
          if (removed.length) canvasChanges.push({ task, action: "delete", shapeIds: removed });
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
          const current = editor.getShape(binding.shapeId as TLShapeId);
          if (
            current?.meta.brandBoardSlot &&
            readGenerationBinding(current.meta)?.taskId !== task.id
          )
            continue;
          const result = getResultForBinding(task, binding);
          if (!result) {
            if (keepEmptyBoardSlot(editor, binding.shapeId as TLShapeId, task.id, "failed")) {
              updatedShapeIds.push(binding.shapeId);
            } else {
              removePlaceholderShape(editor, binding.shapeId);
              deletedShapeIds.push(binding.shapeId);
            }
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
            await updatePlaceholderWithImage(
              editor,
              binding.shapeId,
              result.resultUrl,
              result.mediaId,
              resolvedMeta,
              knownDimensions,
            );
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

      if (useGenerationTaskStore.getState().currentProjectId !== projectId) return;
      await requestCanvasSaveAndWait();
      if (useGenerationTaskStore.getState().currentProjectId !== projectId) return;
      for (const change of canvasChanges) {
        if (change.action === "update" && change.task.status === "succeeded") {
          toast.success(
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
  }, [clearTaskBindings, editor, projectId, t, tasks, pendingBindings]);

  return null;
}

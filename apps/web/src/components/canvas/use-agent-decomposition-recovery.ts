import { useEffect } from "react";
import type { Editor } from "tldraw";
import { postCanvasActionAck } from "@/lib/agent/agent-action-ack";
import { onCanvasSaved, requestCanvasSaveAndWait } from "@/lib/canvas-events";
import {
  getAgentDecomposition,
  getDecomposeResultRootId,
  hasAppliedDecomposeTask,
  prepareAgentDecomposition,
} from "@/lib/decompose-canvas-task";
import { finalizeDecomposeTask } from "@/stores/generation-task-finalize";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

export function useAgentDecompositionRecovery(editor: Editor, projectId: string) {
  useEffect(() => {
    let disposed = false;
    let discovering = false;
    let scheduled = false;
    let acknowledging = false;
    let retries = 0;
    let retryTimer: number | undefined;
    const acknowledged = new Set<string>();

    const isCurrent = () =>
      !disposed &&
      useGenerationTaskStore.getState().currentProjectId === projectId &&
      useAgentStore.getState().editorRef === editor;

    const discover = async () => {
      if (!isCurrent() || discovering) return;
      discovering = true;
      try {
        let cursor: string | null = null;
        do {
          const page = await useGenerationTaskStore
            .getState()
            .browseProjectTasks(projectId, cursor, {
              unappliedAgentDecompositions: true,
              orderBy: "createdAt",
            });
          cursor = page.nextCursor;
        } while (cursor && isCurrent());
      } catch (error) {
        console.error("Failed to recover Agent decomposition tasks", error);
      } finally {
        discovering = false;
      }
    };

    function schedule() {
      if (disposed || scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        reconcile();
      });
    }

    function retry() {
      if (!isCurrent() || retries >= 4 || retryTimer !== undefined) return;
      retryTimer = window.setTimeout(
        () => {
          retryTimer = undefined;
          schedule();
        },
        750 * 2 ** retries++,
      );
    }

    function reconcile() {
      if (!isCurrent()) return;
      const changes = [];
      for (const task of useGenerationTaskStore.getState().tasks.values()) {
        if (task.projectId !== projectId) continue;
        const origin = getAgentDecomposition(task);
        if (!origin) continue;

        try {
          if (!hasAppliedDecomposeTask(editor, task.id)) {
            const active =
              task.status === "queued" ||
              task.status === "running" ||
              task.status === "awaiting_submission";
            const complete = task.status === "succeeded";
            if (!active && !complete) continue;
            const store = useGenerationTaskStore.getState();
            if (!store.decomposeContext.has(task.id)) {
              const context = prepareAgentDecomposition(
                editor,
                task.id,
                origin.sourceShapeId,
                active,
              );
              store.setDecomposeContext(task.id, context);
            }
            if (complete) finalizeDecomposeTask(task, useGenerationTaskStore.getState(), editor);
          }
          if (
            task.status === "succeeded" &&
            !task.retryOfTaskId &&
            !acknowledged.has(task.id) &&
            hasAppliedDecomposeTask(editor, task.id)
          ) {
            changes.push({ taskId: task.id, origin });
          }
        } catch (error) {
          console.error("Failed to apply Agent decomposition on canvas", error);
          retry();
        }
      }
      if (acknowledging || retryTimer !== undefined || !changes.length) return;
      acknowledging = true;
      let failed = false;
      void (async () => {
        await requestCanvasSaveAndWait(undefined, true);
        for (const { taskId, origin } of changes) {
          if (!isCurrent()) return;
          await postCanvasActionAck({
            projectId,
            runId: origin.runId,
            toolCallId: origin.toolCallId,
            success: true,
            canvasChange: {
              action: "create",
              shapeIds: [getDecomposeResultRootId(taskId)],
              taskId,
            },
          });
          acknowledged.add(taskId);
        }
        if (retryTimer === undefined) retries = 0;
      })()
        .catch((error) => {
          failed = true;
          console.error("Failed to confirm saved Agent decomposition", error);
          retry();
        })
        .finally(() => {
          acknowledging = false;
          if (!failed) schedule();
        });
    }

    const resume = () => {
      if (!isCurrent()) return;
      retries = 0;
      schedule();
      void discover();
    };
    const unsubscribeTasks = useGenerationTaskStore.subscribe((state, previous) => {
      if (state.tasks !== previous.tasks || state.currentProjectId !== previous.currentProjectId)
        schedule();
    });
    const unsubscribeSave = onCanvasSaved(schedule);
    schedule();
    void discover();
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      unsubscribeTasks();
      unsubscribeSave();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
    };
  }, [editor, projectId]);
}

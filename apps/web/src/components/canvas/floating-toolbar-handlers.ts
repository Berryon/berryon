import { toast } from "sonner";
import type { Editor, TLShapeId } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { createDecomposePlaceholder } from "@/lib/decompose-canvas-task";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { removePlaceholderShape } from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";

interface HandlerDeps {
  editor: Editor;
  t: (key: string, options?: Record<string, unknown>) => string;
}

// Decompose handler — submits an async Nano Banana 3 decompose task and drops a placeholder.
// The actual layer-shape creation happens in `finalizeDecomposeTask` (store
// side) once the task transitions to `succeeded`.
export async function runDecompose(
  deps: HandlerDeps,
  opts: {
    projectId: string;
    assetUrl: string;
    approvedMicroUsd?: number;
    shapeId: string;
    shapeW: number;
    shapeH: number;
  },
) {
  const { editor, t } = deps;
  const { projectId, assetUrl, shapeId, shapeW, shapeH } = opts;

  let placeholderId: TLShapeId | undefined;
  try {
    placeholderId = createDecomposePlaceholder(editor, {
      sourceShapeId: shapeId,
      modelName: t("imageTools.splitLayers"),
      width: shapeW,
      height: shapeH,
    });
    editor.select(placeholderId);
    const store = useGenerationTaskStore.getState();
    const task = await store.submitDecomposeTask(
      { projectId, imageUrl: assetUrl },
      opts.approvedMicroUsd,
    );
    editor.updateShape({
      id: placeholderId,
      type: "image",
      meta: sanitizeSerializableMeta({
        source: "decomposing",
        modelName: t("imageTools.splitLayers"),
        decompose: { taskId: task.id, sourceShapeId: shapeId },
      }),
    });
    if (useGenerationTaskStore.getState().currentProjectId === projectId) {
      store.setDecomposeContext(task.id, {
        sourceShapeId: shapeId,
        placeholderShapeId: placeholderId,
      });
    }
    requestCanvasSave();
  } catch (error) {
    if (placeholderId) removePlaceholderShape(editor, placeholderId);
    const message = error instanceof Error ? error.message : t("floatingToolbar.decomposeFailed");
    toast.error(message);
  }
}

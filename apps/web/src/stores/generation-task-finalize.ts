/**
 * Finalize handlers for generation tasks.
 *
 * Lives outside the store file so the store stays under the 500-line cap.
 * Each handler is a pure function: it receives the task plus a small slice
 * of the store (the context map and a context-clear callback) and performs
 * the canvas-side side effects via the editor obtained from useAgentStore.
 */

import { type DecomposedLayer, ERROR_CODES, type GenerationTaskSummary } from "@repo/shared";
import { toast } from "sonner";
import { createShapeId, type TLImageShape, type TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  type DecomposeContextEntry,
  getAgentDecomposition,
  getDecomposeResultRootId,
  getDecomposeSourceShape,
  hasAppliedDecomposeTask,
  hasDecompositionShapeCapacity,
  placeDecomposition,
  recordAppliedDecomposeTask,
} from "@/lib/decompose-canvas-task";
import { createDecomposedLayerShape, sortLayersForCreation } from "@/lib/decompose-client";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { removePlaceholderShape } from "@/lib/image-assets";
import { useAgentStore } from "./use-agent-store";

export type { DecomposeContextEntry } from "@/lib/decompose-canvas-task";

export interface DecomposeFinalizeContext {
  currentProjectId?: string | null;
  decomposeContext: Map<string, DecomposeContextEntry>;
  clearDecomposeContext: (taskId: string) => void;
}

/**
 * Finalize a decompose task: read the layer results, sort them, and create
 * one image shape per layer next to the source shape. Removes the
 * placeholder created at submit time and clears the context entry.
 *
 * Implementation lives in the store (not a component effect) so that
 * finalization fires whether the canvas is mounted, navigated away from, or
 * being replayed by `browseProjectTasks` after a refresh.
 */
export function finalizeDecomposeTask(
  task: GenerationTaskSummary,
  store: DecomposeFinalizeContext,
  editor = useAgentStore.getState().editorRef,
): void {
  if (!editor || (store.currentProjectId && store.currentProjectId !== task.projectId)) return;
  const ctx = store.decomposeContext.get(task.id);
  if (!ctx) return;

  const agent = getAgentDecomposition(task);
  if (agent && hasAppliedDecomposeTask(editor, task.id)) {
    store.clearDecomposeContext(task.id);
    if (editor.getShape(ctx.placeholderShapeId as TLShapeId)) {
      removePlaceholderShape(editor, ctx.placeholderShapeId);
      requestCanvasSave();
    }
    return;
  }

  const source = getDecomposeSourceShape(editor, ctx.sourceShapeId);
  const pendingShape = editor.getShape(ctx.placeholderShapeId as TLShapeId);
  const placeholder = pendingShape?.type === "image" ? (pendingShape as TLImageShape) : undefined;
  const results = (task.results ?? []).filter(
    (
      result,
    ): result is typeof result & { layerMetadata: NonNullable<typeof result.layerMetadata> } =>
      result.mediaType === "image" && Boolean(result.layerMetadata),
  );
  if (!results.length) return;

  const ordered = sortLayersForCreation(
    results.map<DecomposedLayer>(({ url, layerMetadata }) => ({
      type: layerMetadata.layerType,
      r2Url: url,
      index: layerMetadata.layerIndex,
      zOrder: layerMetadata.zOrder,
      bbox: layerMetadata.bbox,
    })),
  );
  const size = getDecompositionCanvasSize(source, placeholder, results[0].layerMetadata.canvasSize);
  const anchor = placeholder ?? source;
  const pageId = (anchor && editor.getAncestorPageId(anchor)) ?? editor.getCurrentPageId();
  const grouped = ordered.length > 1;
  if (!hasDecompositionShapeCapacity(editor, pageId, ordered.length + Number(grouped))) return;
  const pos = placeholder
    ? editor.getShapePageTransform(placeholder).point()
    : placeDecomposition(editor, source, size);

  const root = agent ? getDecomposeResultRootId(task.id) : createShapeId();
  if (editor.getShape(root)) return;
  const previousAssets = new Set(editor.getAssets().map((asset) => asset.id));
  const createdIds: TLShapeId[] = [];
  let createdGroup = false;
  editor.markHistoryStoppingPoint();
  editor.run(() => {
    try {
      for (const layer of ordered) {
        const result = results.find((item) => item.layerMetadata.layerIndex === layer.index);
        const stableLayerId = grouped
          ? createShapeId(`decompose-layer-${task.id}-${layer.index}`)
          : root;
        if (agent && editor.getShape(stableLayerId))
          throw new Error("Decompose layer already exists");
        const shapeId = createDecomposedLayerShape(
          editor,
          layer,
          pos,
          size.width,
          size.height,
          ctx.sourceShapeId,
          result?.layerMetadata,
          result,
          {
            pageId,
            taskId: agent ? task.id : undefined,
            shapeId: agent ? stableLayerId : undefined,
          },
        );
        if (!editor.getShape(shapeId)) throw new Error("Decompose layer was not created");
        createdIds.push(shapeId);
      }
      if (grouped) {
        // Native groupShapes requires the select tool.
        editor.createShape({
          id: root,
          type: "group",
          parentId: pageId,
          x: pos.x,
          y: pos.y,
          meta: sanitizeSerializableMeta({
            name: i18n.t("canvas:layers.decomposedGroup"),
            decompositionTaskId: agent ? task.id : undefined,
            decompositionSourceId: ctx.sourceShapeId,
            exportBounds: { x: 0, y: 0, w: size.width, h: size.height },
          }),
        });
        createdGroup = editor.getShape(root)?.type === "group";
        if (!createdGroup) throw new Error("Decompose group was not created");
        editor.reparentShapes(createdIds, root);
      }
      if (
        createdIds.some((id) => editor.getShape(id)?.parentId !== (grouped ? root : pageId)) ||
        (grouped && editor.getShape(root)?.parentId !== pageId)
      ) {
        throw new Error("Decompose result was not attached to the target page");
      }
      if (agent) recordAppliedDecomposeTask(editor, task.id);
    } catch (error) {
      editor.deleteShapes(createdGroup ? [...createdIds, root] : createdIds);
      editor.deleteAssets(editor.getAssets().filter((asset) => !previousAssets.has(asset.id)));
      throw error;
    }
    if (placeholder) removePlaceholderShape(editor, placeholder.id);
  });
  store.clearDecomposeContext(task.id);

  if (
    pageId === editor.getCurrentPageId() &&
    editor.getCurrentToolId() === "select" &&
    !editor.getEditingShapeId()
  ) {
    editor.select(createdIds.length > 1 ? root : createdIds[0]);
  }
  requestCanvasSave();
}

function getDecompositionCanvasSize(
  source: TLImageShape | undefined,
  placeholder: TLImageShape | undefined,
  canvasSize: { width: number; height: number } | undefined,
) {
  const anchor = placeholder ?? source;
  const width = anchor?.props.w ?? 480;
  const height = anchor?.props.h ?? 480;
  if (source || !canvasSize || canvasSize.width <= 0 || canvasSize.height <= 0)
    return { width, height };
  const scale = Math.min(width / canvasSize.width, height / canvasSize.height);
  return { width: canvasSize.width * scale, height: canvasSize.height * scale };
}

/**
 * Finalize a failed decompose task: tear down the placeholder, clear the
 * context entry, and surface a user-visible toast. We map the
 * `DECOMPOSE_NO_SUBJECT` error code to a dedicated copy ("no subjects
 * found in this image") and fall back to the generic "split layers failed"
 * for everything else.
 */
export function finalizeFailedDecomposeTask(
  task: GenerationTaskSummary,
  store: DecomposeFinalizeContext,
  editor = useAgentStore.getState().editorRef,
): void {
  if (!editor || (store.currentProjectId && store.currentProjectId !== task.projectId)) return;
  const ctx = store.decomposeContext.get(task.id);
  if (!ctx) return;

  if (editor.getShape(ctx.placeholderShapeId as TLShapeId)) {
    removePlaceholderShape(editor, ctx.placeholderShapeId);
    requestCanvasSave();
  }

  store.clearDecomposeContext(task.id);

  const messageKey =
    task.errorCode === ERROR_CODES.DECOMPOSE_NO_SUBJECT
      ? "canvas:floatingToolbar.decomposeNoSubject"
      : "canvas:floatingToolbar.decomposeFailed";
  toast.error(i18n.t(messageKey));
}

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
import { placeNextToShape } from "@/lib/canvas-placement";
import { createDecomposedLayerShape, sortLayersForCreation } from "@/lib/decompose-client";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { removePlaceholderShape } from "@/lib/image-assets";
import { useAgentStore } from "./use-agent-store";

export interface DecomposeContextEntry {
  sourceShapeId: string;
  placeholderShapeId: string;
}

/**
 * Minimal slice of the generation-task store that the finalize handlers
 * need. Defined as a structural interface so we don't pull in the full
 * store type and create an import cycle.
 */
export interface DecomposeFinalizeContext {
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
): void {
  const editor = useAgentStore.getState().editorRef;
  if (!editor) {
    return;
  }

  const ctx = store.decomposeContext.get(task.id);
  if (!ctx) {
    return;
  }

  const sourceShape = editor.getShape(ctx.sourceShapeId as TLShapeId);
  // Fall back to the placeholder if the source was deleted. The
  // `anchorShape.type === "image"` guard below ensures we only proceed when
  // the anchor is an image shape; if neither anchor exists or the anchor
  // isn't an image (shouldn't happen in practice but defended against),
  // we drop the placeholder and abandon finalization.
  const anchorShapeId = sourceShape ? ctx.sourceShapeId : ctx.placeholderShapeId;
  const anchorShape = sourceShape ?? editor.getShape(ctx.placeholderShapeId as TLShapeId);
  if (anchorShape?.type !== "image") {
    removePlaceholderShape(editor, ctx.placeholderShapeId);
    store.clearDecomposeContext(task.id);
    return;
  }

  const imageShape = anchorShape as TLImageShape;
  const sourceW = imageShape.props.w;
  const sourceH = imageShape.props.h;

  const results = task.results ?? [];
  const layers: DecomposedLayer[] = results
    .filter((r): r is typeof r & { layerMetadata: NonNullable<typeof r.layerMetadata> } =>
      Boolean(r.layerMetadata),
    )
    .map((r) => ({
      type: r.layerMetadata.layerType,
      r2Url: r.url,
      index: r.layerMetadata.layerIndex,
      bbox: r.layerMetadata.bbox,
    }));

  const ordered = sortLayersForCreation(layers);
  // Anchor layer placement at the placeholder's actual position when it
  // still exists, so the new layer shapes literally replace the placeholder
  // rather than being deflected to a third spot by `placeNextToShape`'s
  // collision avoidance. Falls back to placing next to the source when the
  // placeholder is gone (manual deletion, etc.).
  const placeholder = editor.getShape(ctx.placeholderShapeId as TLShapeId) as
    | TLImageShape
    | undefined;
  const pos =
    placeholder && placeholder.type === "image"
      ? editor.getShapePageTransform(placeholder).point()
      : placeNextToShape(editor, anchorShapeId, { width: sourceW, height: sourceH });

  // Track the (layer -> shape id) mapping so we can select the top subject
  // after creation. Sync version did this; the migration dropped it.
  editor.markHistoryStoppingPoint();
  const createdByLayer = new Map<DecomposedLayer, TLShapeId>();
  for (const layer of ordered) {
    const layerShapeId = createDecomposedLayerShape(
      editor,
      layer,
      pos,
      sourceW,
      sourceH,
      ctx.sourceShapeId,
    );
    const metadata = results.find(
      (r) => r.layerMetadata?.layerIndex === layer.index,
    )?.layerMetadata;
    const created = editor.getShape(layerShapeId);
    if (created && metadata?.name)
      editor.updateShape({
        id: layerShapeId,
        type: created.type,
        meta: sanitizeSerializableMeta({
          ...created.meta,
          name: metadata.name,
          description: metadata.description,
        }),
      });
    createdByLayer.set(layer, layerShapeId);
  }

  removePlaceholderShape(editor, ctx.placeholderShapeId);
  store.clearDecomposeContext(task.id);

  const createdIds = [...createdByLayer.values()];
  if (createdIds.length > 1) {
    const groupId = createShapeId();
    // Results can arrive while a text/drawing tool is active. Native groupShapes
    // only runs in the select tool; build the same native group in one transaction.
    editor.run(() => {
      editor.createShape({
        id: groupId,
        type: "group",
        parentId: editor.getCurrentPageId(),
        x: pos.x,
        y: pos.y,
        meta: sanitizeSerializableMeta({
          name: i18n.t("canvas:layers.decomposedGroup"),
          decompositionSourceId: ctx.sourceShapeId,
          exportBounds: { x: 0, y: 0, w: sourceW, h: sourceH },
        }),
      });
      editor.reparentShapes(createdIds, groupId);
    });
    if (editor.getCurrentToolId() === "select" && !editor.getEditingShapeId())
      editor.select(groupId);
  } else if (
    createdIds.length &&
    editor.getCurrentToolId() === "select" &&
    !editor.getEditingShapeId()
  )
    editor.select(createdIds[0]);

  // Persist the new layer shapes so they survive a reload. Mirrors the call
  // in `generation-task-sync.tsx` after binding-driven placeholder updates.
  requestCanvasSave();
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
): void {
  const editor = useAgentStore.getState().editorRef;
  const ctx = store.decomposeContext.get(task.id);

  if (editor && ctx) {
    removePlaceholderShape(editor, ctx.placeholderShapeId);
    requestCanvasSave();
  }

  if (ctx) {
    store.clearDecomposeContext(task.id);
  }

  const messageKey =
    task.errorCode === ERROR_CODES.DECOMPOSE_NO_SUBJECT
      ? "canvas:floatingToolbar.decomposeNoSubject"
      : "canvas:floatingToolbar.decomposeFailed";
  toast.error(i18n.t(messageKey));
}

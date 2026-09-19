import type { GenerationTaskResult } from "@repo/shared";
import { createShapeId, type Editor, type TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { createDecomposedLayerShape } from "./decompose-client";
import { sanitizeSerializableMeta } from "./generation-binding";
import { readLayerizeDraft } from "./layerize-draft";

/** A persisted group marker makes reloading/retrying after a failed save idempotent. */
export function importDecomposedTask(
  editor: Editor,
  taskId: string,
  results: GenerationTaskResult[],
) {
  const groupId = createShapeId(`marketing-${taskId}`);
  const imported =
    editor.getShape(groupId) ??
    editor.getCurrentPageShapes().find((shape) => shape.meta.marketingTaskId === taskId);
  if (imported) return imported.id;
  const patches = readLayerizeDraft(taskId)?.layers ?? [];
  const layers = results
    .flatMap((result) => {
      if (result.mediaType !== "image" || !result.layerMetadata) return [];
      const patch = patches.find((entry) => entry.index === result.layerMetadata!.layerIndex);
      return [{ ...result, layerMetadata: { ...result.layerMetadata, ...patch } }];
    })
    .sort(
      (a, b) =>
        (a.layerMetadata.zOrder ?? a.layerMetadata.layerIndex) -
        (b.layerMetadata.zOrder ?? b.layerMetadata.layerIndex),
    );
  if (!layers.length) throw new Error("The task has no image layers");
  const reference =
    layers.find((layer) => layer.layerMetadata.layerType === "background") ?? layers[0];
  const width = reference.layerMetadata.canvasSize?.width ?? reference.width ?? 1024;
  const height = reference.layerMetadata.canvasSize?.height ?? reference.height ?? 1024;
  const center = editor.getViewportPageBounds().center;
  const pos = { x: center.x - width / 2, y: center.y - height / 2 };
  editor.markHistoryStoppingPoint();
  const createdIds: TLShapeId[] = [];
  let rootId = groupId;
  editor.run(() => {
    try {
      for (const result of layers) {
        const metadata = result.layerMetadata;
        createdIds.push(
          createDecomposedLayerShape(
            editor,
            {
              type: metadata.layerType,
              index: metadata.layerIndex,
              bbox: metadata.bbox,
              r2Url: result.url,
            },
            pos,
            width,
            height,
            taskId,
            metadata,
            result,
          ),
        );
      }
      if (createdIds.length === 1) {
        rootId = createdIds[0];
        const created = editor.getShape(rootId)!;
        editor.updateShape({
          id: rootId,
          type: created.type,
          meta: sanitizeSerializableMeta({ ...created.meta, marketingTaskId: taskId }),
        });
        return;
      }
      editor.createShape({
        id: groupId,
        type: "group",
        x: pos.x,
        y: pos.y,
        meta: sanitizeSerializableMeta({
          name: i18n.t("canvas:layers.decomposedGroup"),
          marketingTaskId: taskId,
          exportBounds: { x: 0, y: 0, w: width, h: height },
        }),
      });
      // Native groups dissolve when they have one child: attach the entire set together.
      editor.reparentShapes(createdIds, groupId);
    } catch (error) {
      editor.deleteShapes([...createdIds, groupId]);
      throw error;
    }
  });
  editor.select(rootId);
  editor.zoomToSelection({ animation: { duration: 0 } });
  return rootId;
}

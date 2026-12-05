import {
  extractImageTaskPayload,
  type GenerationTaskSummary,
  generationTaskAgentOriginSchema,
} from "@repo/shared";
import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLImageShape,
  type TLPageId,
  type TLShapeId,
} from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "./canvas-events";
import { placeNextToShape } from "./canvas-placement";
import { findNonOverlappingPosition } from "./canvas-position";
import { readDecomposeRecovery } from "./decompose-recovery";
import { sanitizeSerializableMeta } from "./generation-binding";
import { getPlaceholderDimensions, PLACEHOLDER_IMAGE } from "./image-assets-helpers";

export interface DecomposeContextEntry {
  sourceShapeId?: string;
  placeholderShapeId: string;
}

export function getAgentDecomposition(task: GenerationTaskSummary) {
  if (task.source !== "agent" || task.type !== "image_generate") return null;
  try {
    const tagged = extractImageTaskPayload(task.requestPayload);
    if (tagged.operation !== "decompose") return null;
    const origin = generationTaskAgentOriginSchema.safeParse(tagged.metadata?.agent);
    return origin.success && origin.data.toolName === "decompose_image" ? origin.data : null;
  } catch {
    return null;
  }
}

export function getDecomposeSourceShape(editor: Editor, sourceShapeId?: string) {
  const shape = sourceShapeId ? editor.getShape(sourceShapeId as TLShapeId) : undefined;
  return shape?.type === "image" ? (shape as TLImageShape) : undefined;
}

export function hasDecompositionShapeCapacity(editor: Editor, pageId: TLPageId, count: number) {
  const limit = editor.options.maxShapesPerPage;
  return (
    !editor.getIsReadonly() &&
    editor.getPageShapeIds(pageId).size + count <= limit &&
    editor.getCurrentPageShapeIds().size < limit
  );
}

export function placeDecomposition(
  editor: Editor,
  source: TLImageShape | undefined,
  size: { width: number; height: number },
) {
  if (source && editor.isShapeInPage(source) && !editor.isShapeHidden(source)) {
    return placeNextToShape(editor, source.id, size);
  }
  // Page placement is independent of the current editor view.
  if (source && !editor.isShapeInPage(source)) {
    const bounds = editor.getShapePageBounds(source);
    if (bounds) return { x: bounds.maxX + 20, y: bounds.y };
  }
  return findNonOverlappingPosition(editor, [], size.width, size.height);
}

export function getDecomposeResultRootId(taskId: string) {
  return createShapeId(`decompose-result-${taskId}`);
}

export function hasAppliedDecomposeTask(editor: Editor, taskId: string) {
  const applied = editor.getDocumentSettings().meta.appliedDecomposeTasks;
  return Array.isArray(applied) && applied.includes(taskId);
}

export function recordAppliedDecomposeTask(editor: Editor, taskId: string) {
  const { meta } = editor.getDocumentSettings();
  const previous = Array.isArray(meta.appliedDecomposeTasks) ? meta.appliedDecomposeTasks : [];
  editor.updateDocumentSettings({
    meta: { ...meta, appliedDecomposeTasks: [...previous, taskId] },
  });
}

export function createDecomposePlaceholder(
  editor: Editor,
  {
    id = createShapeId(),
    modelName,
    sourceShapeId,
    taskId,
    width,
    height,
  }: {
    id?: TLShapeId;
    modelName: string;
    sourceShapeId?: string;
    taskId?: string;
    width: number;
    height: number;
  },
) {
  const source = getDecomposeSourceShape(editor, sourceShapeId);
  const pageId = (source && editor.getAncestorPageId(source)) ?? editor.getCurrentPageId();
  if (!hasDecompositionShapeCapacity(editor, pageId, 1)) {
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  }
  const position = placeDecomposition(editor, source, { width, height });
  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: "placeholder",
        src: PLACEHOLDER_IMAGE,
        w: 1,
        h: 1,
        mimeType: "image/png",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  try {
    editor.createShape<TLImageShape>({
      id,
      type: "image",
      parentId: pageId,
      x: position.x,
      y: position.y,
      props: { assetId, w: width, h: height },
      meta: sanitizeSerializableMeta({
        source: "decomposing",
        modelName,
        decompose: taskId ? { taskId, sourceShapeId } : undefined,
      }),
    });
    if (!editor.getShape(id)) throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  } catch (error) {
    editor.deleteAssets([assetId]);
    throw error;
  }
  return id;
}

/** Prepare a pending card, or a context for already completed tasks that never reached this canvas. */
export function prepareAgentDecomposition(
  editor: Editor,
  taskId: string,
  sourceShapeId: string | undefined,
  showPlaceholder: boolean,
  aspectRatio = "1:1",
): DecomposeContextEntry {
  const placeholderShapeId = createShapeId(`decompose-task-${taskId}`);
  const existing = editor.getShape(placeholderShapeId);
  const recovery = readDecomposeRecovery(existing?.meta);
  if (recovery?.taskId === taskId) {
    return { placeholderShapeId, sourceShapeId: recovery.sourceShapeId };
  }
  if (showPlaceholder && !existing && !hasAppliedDecomposeTask(editor, taskId)) {
    const source = getDecomposeSourceShape(editor, sourceShapeId);
    const pageId = (source && editor.getAncestorPageId(source)) ?? editor.getCurrentPageId();
    if (!hasDecompositionShapeCapacity(editor, pageId, 1)) {
      return { placeholderShapeId, sourceShapeId };
    }
    const fallback = getPlaceholderDimensions(aspectRatio);
    createDecomposePlaceholder(editor, {
      id: placeholderShapeId,
      taskId,
      sourceShapeId,
      modelName: i18n.t("canvas:floatingToolbar.decompose"),
      width: source?.props.w ?? fallback.width,
      height: source?.props.h ?? fallback.height,
    });
    requestCanvasSave();
  }
  return { placeholderShapeId, sourceShapeId };
}

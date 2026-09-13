import {
  Box,
  type Editor,
  getIndicesBetween,
  Mat,
  sortByIndex,
  type TLParentId,
  type TLShape,
  type TLShapeId,
} from "tldraw";
import { requestCanvasSave } from "./canvas-events";
import { sanitizeSerializableMeta } from "./generation-binding";

export function selectionRoots(editor: Editor, ids: TLShapeId[]) {
  const selected = new Set(ids);
  return ids.filter((id) => !editor.getShapeAncestors(id).some((s) => selected.has(s.id)));
}

export function editableSiblings(editor: Editor, ids: TLShapeId[]) {
  if (editor.getIsReadonly()) return false;
  if (ids.some((id) => !editor.getShape(id))) return false;
  const shapes = selectionRoots(editor, ids)
    .map((id) => editor.getShape(id))
    .filter((s): s is TLShape => !!s);
  return (
    shapes.length > 0 &&
    shapes.every((s) => s.parentId === shapes[0].parentId && !editor.isShapeOrAncestorLocked(s))
  );
}

export function reorderLayers(
  editor: Editor,
  action: "front" | "forward" | "backward" | "back",
  ids = editor.getSelectedShapeIds(),
) {
  ids = selectionRoots(editor, ids);
  if (!editableSiblings(editor, ids)) return;
  editor.markHistoryStoppingPoint();
  editor.run(() => {
    if (action === "front") editor.bringToFront(ids);
    if (action === "back") editor.sendToBack(ids);
    if (action === "forward") editor.bringForward(ids, { considerAllShapes: true });
    if (action === "backward") editor.sendBackward(ids, { considerAllShapes: true });
  });
  requestCanvasSave();
}

export function canMoveLayers(editor: Editor, ids: TLShapeId[], parentId: TLParentId) {
  if (!editableSiblings(editor, ids)) return false;
  const parent = editor.getShape(parentId);
  if (
    parentId !== editor.getCurrentPageId() &&
    (parent?.type !== "group" || editor.isShapeOrAncestorLocked(parent))
  )
    return false;
  return ids.every((id) => id !== parentId && !editor.hasAncestor(parent, id));
}

/** Insert in bottom-to-top sibling order. Native reparenting preserves page transforms. */
export function moveLayers(
  editor: Editor,
  ids: TLShapeId[],
  parentId: TLParentId,
  beforeId?: TLShapeId,
) {
  ids = selectionRoots(editor, ids);
  if (!canMoveLayers(editor, ids, parentId)) return false;
  const restoreRemainders = preserveGroupRemainders(editor, ids);
  const moving = new Set(ids);
  const shapes = ids.map((id) => editor.getShape(id)!).sort(sortByIndex);
  const siblings = editor.getSortedChildIdsForParent(parentId).filter((id) => !moving.has(id));
  const insertion = beforeId ? siblings.indexOf(beforeId) : siblings.length;
  if (insertion < 0) return false;
  const lowerId = siblings[insertion - 1];
  const lower = lowerId ? editor.getShape(lowerId)?.index : undefined;
  const upperId = siblings[insertion];
  const upper = upperId ? editor.getShape(upperId)?.index : undefined;
  const indices = getIndicesBetween(lower, upper, shapes.length);
  editor.markHistoryStoppingPoint();
  editor.run(() => {
    editor.reparentShapes(shapes, parentId);
    editor.updateShapes(
      shapes.map((shape, i) => ({ id: shape.id, type: shape.type, index: indices[i] })),
    );
    editor.setSelectedShapes(ids);
  });
  restoreRemainders();
  requestCanvasSave();
  return true;
}

export function toggleLayerHidden(editor: Editor, id: TLShapeId) {
  const shape = editor.getShape(id);
  if (!shape || editor.getShapeAncestors(shape).some((s) => s.isLocked)) return;
  const previous = shape.meta.layerVisibleOpacity;
  const opacity = shape.opacity === 0 && typeof previous === "number" ? previous : 1;
  editor.markHistoryStoppingPoint();
  editor.run(
    () =>
      editor.updateShape({
        id,
        type: shape.type,
        opacity: shape.opacity === 0 ? opacity : 0,
        meta: sanitizeSerializableMeta({
          ...shape.meta,
          layerVisibleOpacity: shape.opacity === 0 ? opacity : shape.opacity,
        }),
      }),
    { ignoreShapeLock: true },
  );
  requestCanvasSave();
}

/** Called once when opening the menu, before any action reads selection. */
export function selectContextTarget(editor: Editor) {
  const hit = editor.getShapeAtPoint(editor.inputs.currentPagePoint, {
    hitInside: true,
    margin: 0,
  });
  if (!hit) {
    editor.selectNone();
    return;
  }
  const selected = editor.getSelectedShapeIds();
  if (selected.some((id) => id === hit.id || editor.hasAncestor(hit, id))) return;
  editor.select(editor.getOutermostSelectableShape(hit).id);
}

export function groupLayers(editor: Editor, warn: () => boolean) {
  const ids = selectionRoots(editor, editor.getSelectedShapeIds());
  if (ids.length < 2 || !editableSiblings(editor, ids)) return;
  const siblings = editor.getSortedChildIdsForParent(editor.getShape(ids[0])!.parentId);
  const positions = ids.map((id) => siblings.indexOf(id));
  if (Math.max(...positions) - Math.min(...positions) + 1 !== ids.length && !warn()) return;
  editor.setCurrentTool("select");
  editor.markHistoryStoppingPoint();
  editor.groupShapes(ids);
  requestCanvasSave();
}

export function ungroupLayers(editor: Editor) {
  const ids = selectionRoots(editor, editor.getSelectedShapeIds());
  if (!editableSiblings(editor, ids)) return;
  const groups = ids.map((id) => editor.getShape(id)!).filter((s) => s.type === "group");
  editor.setCurrentTool("select");
  editor.markHistoryStoppingPoint();
  editor.run(
    () => {
      // Native ungroup preserves transforms, but not group opacity.
      for (const group of groups) {
        editor.updateShapes(
          editor.getSortedChildIdsForParent(group.id).map((id) => {
            const child = editor.getShape(id)!;
            return {
              id,
              type: child.type,
              opacity: child.opacity * group.opacity,
              meta: sanitizeSerializableMeta({
                ...child.meta,
                layerVisibleOpacity: visibleOpacity(child) * visibleOpacity(group),
              }),
            };
          }),
        );
      }
      editor.ungroupShapes(groups);
    },
    { ignoreShapeLock: true },
  );
  requestCanvasSave();
}

function visibleOpacity(shape: TLShape) {
  return shape.opacity === 0 && typeof shape.meta.layerVisibleOpacity === "number"
    ? shape.meta.layerVisibleOpacity
    : shape.opacity;
}

/** Native groups dissolve when one child remains. Keep that child at the group's former level. */
export function preserveGroupRemainders(editor: Editor, leaving: TLShapeId[]) {
  const leavingSet = new Set(leaving);
  const ancestors = new Map(
    leaving
      .flatMap((id) => editor.getShapeAncestors(id))
      .filter((s) => s.type === "group")
      .map((s) => [s.id, s]),
  );
  const remainders = [...ancestors.values()].flatMap((group) => {
    const ids = editor.getSortedChildIdsForParent(group.id).filter((id) => !leavingSet.has(id));
    if (!ids.length) return [];
    const children = ids.map((id) => editor.getShape(id)!);
    const original = group.meta.exportBounds as
      | { x: number; y: number; w: number; h: number }
      | undefined;
    const points =
      original && [original.x, original.y, original.w, original.h].every(Number.isFinite)
        ? new Box(original.x, original.y, original.w, original.h).corners.map((p) =>
            editor.getShapePageTransform(group).applyToPoint(p),
          )
        : undefined;
    return [{ group, children, points }];
  });
  return () =>
    editor.run(
      () => {
        for (const { group, children, points } of remainders) {
          if (editor.getShape(group.id)) continue;
          const remaining = children.filter(
            (child) => editor.getShape(child.id)?.parentId === group.parentId,
          );
          if (remaining.length !== 1) continue;
          const child = remaining[0];
          const survivor = editor.getShape(child.id)!;
          let exportBounds = survivor.meta.exportBounds;
          if (points) {
            const inverse = Mat.Inverse(editor.getShapePageTransform(survivor));
            const box = Box.FromPoints(points.map((p) => Mat.applyToPoint(inverse, p)));
            exportBounds = { x: box.x, y: box.y, w: box.w, h: box.h };
          }
          editor.updateShape({
            id: survivor.id,
            type: survivor.type,
            index: group.index,
            opacity: child.opacity * group.opacity,
            meta: sanitizeSerializableMeta({
              ...survivor.meta,
              exportBounds,
              decompositionSourceId:
                survivor.meta.decompositionSourceId ?? group.meta.decompositionSourceId,
              layerVisibleOpacity: visibleOpacity(child) * visibleOpacity(group),
            }),
          });
        }
      },
      { ignoreShapeLock: true },
    );
}

/** Keyboard/context-menu deletion also triggers native single-child group dissolution. */
export function registerGroupDeleteProtection(editor: Editor) {
  const restores = new Map<TLParentId, () => void>();
  const before = editor.sideEffects.registerBeforeDeleteHandler("shape", (shape) => {
    if (!restores.has(shape.parentId) && editor.getShape(shape.parentId)?.type === "group")
      restores.set(shape.parentId, preserveGroupRemainders(editor, [shape.id]));
  });
  const complete = editor.sideEffects.registerOperationCompleteHandler(() => {
    const pending = [...restores.values()];
    restores.clear();
    for (const restore of pending) restore();
  });
  return () => {
    before();
    complete();
  };
}

export function activateCanvasTextTool(editor: Editor) {
  const selected = editor.getOnlySelectedShape();
  if (selected && editor.isShapeOrAncestorLocked(selected)) return;
  if (selected?.type === "group") editor.setFocusedGroup(selected.id);
  else if (selected) {
    const parent = editor.getShape(selected.parentId);
    editor.setFocusedGroup(parent?.type === "group" ? parent.id : null);
  }
  editor.setCurrentTool("text");
  editor.getContainer().focus();
}

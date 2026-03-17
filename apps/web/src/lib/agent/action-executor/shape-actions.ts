/**
 * Basic canvas shape manipulation actions
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import type { Editor, createShapeId } from "tldraw";

export function executeMoveShape(
  action: { shapeId: string; x: number; y: number },
  editor: Editor,
): boolean {
  try {
    const shape = editor.getShape(action.shapeId as ReturnType<typeof createShapeId>);
    if (!shape) {
      console.warn("[Agent] Shape not found for move:", action.shapeId);
      return false;
    }

    editor.updateShape({
      id: shape.id,
      type: shape.type,
      x: action.x,
      y: action.y,
    });
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to move shape:", err);
    return false;
  }
}

export function executeDeleteShape(action: { shapeId: string }, editor: Editor): boolean {
  try {
    const shape = editor.getShape(action.shapeId as ReturnType<typeof createShapeId>);
    if (!shape) {
      console.warn("[Agent] Shape not found for delete:", action.shapeId);
      return false;
    }

    editor.deleteShape(shape.id);
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to delete shape:", err);
    return false;
  }
}

export function executeSelectShape(action: { shapeIds: string[] }, editor: Editor): boolean {
  try {
    // Filter to only valid existing shape IDs
    const validIds = action.shapeIds.filter((id) =>
      editor.getShape(id as ReturnType<typeof createShapeId>),
    );

    if (validIds.length === 0) {
      console.warn("[Agent] No valid shapes to select");
      return false;
    }

    editor.select(...(validIds as ReturnType<typeof createShapeId>[]));
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to select shapes:", err);
    return false;
  }
}

export function executeArrangeShapes(
  action: { layout: string; positions: { shapeId: string; x: number; y: number }[] },
  editor: Editor,
): boolean {
  try {
    let updated = 0;
    for (const pos of action.positions) {
      const shape = editor.getShape(pos.shapeId as ReturnType<typeof createShapeId>);
      if (!shape) continue;
      editor.updateShape({ id: shape.id, type: shape.type, x: pos.x, y: pos.y });
      updated++;
    }
    if (updated === 0) return false;
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to arrange shapes:", err);
    return false;
  }
}

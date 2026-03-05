/**
 * Basic canvas shape manipulation actions
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { type Editor, createShapeId } from "tldraw";

export function executeCreateCharacterCard(
  action: {
    name: string;
    description?: string;
    tags?: string[];
    position?: { x: number; y: number };
  },
  editor: Editor,
): boolean {
  try {
    // Default position: viewport center
    const viewportCenter = editor.getViewportScreenCenter();
    const pagePoint = editor.screenToPage(viewportCenter);
    const x = action.position?.x ?? pagePoint.x;
    const y = action.position?.y ?? pagePoint.y;

    const id = createShapeId();
    editor.createShape({
      id,
      type: CHARACTER_CARD_TYPE,
      x,
      y,
      props: {
        name: action.name,
        description: action.description ?? "",
        tags: action.tags ?? [],
        referenceImageUrls: [],
        w: 240,
        h: 320,
      },
    });

    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create character card:", err);
    return false;
  }
}

export function executeUpdateCharacterCard(
  action: {
    shapeId: string;
    name?: string;
    description?: string;
    tags?: string[];
  },
  editor: Editor,
): boolean {
  try {
    const shape = editor.getShape(action.shapeId as ReturnType<typeof createShapeId>);
    if (!shape) {
      console.warn("[Agent] Shape not found for update:", action.shapeId);
      return false;
    }

    const updates: Record<string, unknown> = {};
    if (action.name !== undefined) updates.name = action.name;
    if (action.description !== undefined) updates.description = action.description;
    if (action.tags !== undefined) updates.tags = action.tags;

    if (Object.keys(updates).length > 0) {
      editor.updateShape({
        id: shape.id,
        type: shape.type,
        props: updates,
      });
      requestCanvasSave();
    }
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to update character card:", err);
    return false;
  }
}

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

/** Find a character card by name and set its isGeneratingImage state */
export function setCharacterCardGenerating(
  editor: Editor,
  name: string,
  generating: boolean,
): void {
  const allShapes = editor.getCurrentPageShapes();
  const cardShape = allShapes.find(
    (s) => s.type === CHARACTER_CARD_TYPE && (s.props as { name?: string }).name === name,
  );
  if (cardShape) {
    editor.updateShape({
      id: cardShape.id,
      type: CHARACTER_CARD_TYPE,
      props: { isGeneratingImage: generating },
    });
  }
}

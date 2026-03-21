/**
 * Script agent actions — create and update script shapes on canvas
 */

import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import type { Editor, TLShapeId } from "tldraw";

export function executeCreateScript(
  action: { title?: string; content: string; position?: { x: number; y: number } },
  editor: Editor,
): boolean {
  try {
    const viewport = editor.getViewportPageBounds();
    const DEFAULT_W = 400;
    const DEFAULT_H = 320;
    const center = action.position ?? {
      x: viewport.x + viewport.w / 2,
      y: viewport.y + viewport.h / 2,
    };
    editor.createShape({
      type: SCRIPT_SHAPE_TYPE,
      x: center.x - DEFAULT_W / 2,
      y: center.y - DEFAULT_H / 2,
      props: {
        title: action.title || i18n.t("canvas:defaults.script"),
        content: action.content,
      },
    });
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create script shape:", err);
    return false;
  }
}

export function executeUpdateScript(
  action: { shapeId: string; title?: string; content?: string },
  editor: Editor,
): boolean {
  try {
    const updates: Record<string, unknown> = {};
    if (action.title !== undefined) updates.title = action.title;
    if (action.content !== undefined) updates.content = action.content;
    if (Object.keys(updates).length === 0) return true;
    editor.updateShape({
      id: action.shapeId as TLShapeId,
      type: SCRIPT_SHAPE_TYPE,
      props: updates,
    });
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to update script shape:", err);
    return false;
  }
}

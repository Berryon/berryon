/**
 * Script agent actions — create and update script shapes on canvas
 */

import { i18n } from "@/i18n";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import type { ScriptCommittedConstraints } from "@/lib/shapes/script/script-types";
import { type Editor, type TLShapeId, createShapeId } from "tldraw";
import { getShapeByAgentId } from "./shape-actions";

export async function executeCreateScript(
  action: {
    shapeId?: string;
    title?: string;
    content: string;
    primaryArtifact?: string;
    committedIdentity?: string;
    committedConstraints?: ScriptCommittedConstraints;
    position?: { x: number; y: number };
  },
  editor: Editor,
): Promise<boolean> {
  try {
    const viewport = editor.getViewportPageBounds();
    const DEFAULT_W = 400;
    const DEFAULT_H = 320;
    const center = action.position ?? {
      x: viewport.x + viewport.w / 2,
      y: viewport.y + viewport.h / 2,
    };
    editor.createShape({
      id: action.shapeId ? (action.shapeId as TLShapeId) : createShapeId(),
      type: SCRIPT_SHAPE_TYPE,
      x: center.x - DEFAULT_W / 2,
      y: center.y - DEFAULT_H / 2,
      props: {
        title: action.title || i18n.t("canvas:defaults.script"),
        content: action.content,
        ...(action.primaryArtifact ? { primaryArtifact: action.primaryArtifact } : {}),
        ...(action.committedIdentity ? { committedIdentity: action.committedIdentity } : {}),
        ...(action.committedConstraints
          ? { committedConstraints: action.committedConstraints }
          : {}),
      },
    });
    await requestCanvasSaveAndWait();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create script shape:", err);
    return false;
  }
}

export async function executeUpdateScript(
  action: {
    shapeId: string;
    title?: string;
    content?: string;
    mode?: "replace" | "append";
    committedIdentity?: string;
    committedConstraints?: ScriptCommittedConstraints;
  },
  editor: Editor,
): Promise<boolean> {
  try {
    const shape = getShapeByAgentId(editor, action.shapeId);
    if (!shape || shape.type !== SCRIPT_SHAPE_TYPE) {
      console.warn("[Agent] Script shape not found for update:", action.shapeId);
      return false;
    }
    const updates: Record<string, unknown> = {};
    if (action.title !== undefined) updates.title = action.title;
    if (action.content !== undefined) {
      const existingContent = String((shape.props as { content?: unknown }).content ?? "");
      updates.content =
        action.mode === "append" && existingContent
          ? `${existingContent}\n\n${action.content}`
          : action.content;
    }
    if (action.committedIdentity !== undefined) {
      updates.committedIdentity = action.committedIdentity;
    }
    if (action.committedConstraints !== undefined) {
      updates.committedConstraints = action.committedConstraints;
    }
    if (Object.keys(updates).length === 0) return true;
    editor.updateShape({
      id: shape.id,
      type: SCRIPT_SHAPE_TYPE,
      props: updates,
    });
    await requestCanvasSaveAndWait();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to update script shape:", err);
    return false;
  }
}

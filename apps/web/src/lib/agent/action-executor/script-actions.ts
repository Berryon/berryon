/**
 * Script parsing agent actions — creates storyboard shapes from parsed script frames
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_SHAPE_TYPE } from "@/lib/shapes/storyboard/storyboard-types";
import { type Editor, type TLShapeId, createShapeId } from "tldraw";
import { toast } from "sonner";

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
        title: action.title || "脚本",
        content: action.content,
        isGenerating: false,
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

export function executeParseScriptResult(
  action: {
    scriptShapeId?: string;
    frames: { order: number; description: string; dialogue: string; shotType: string }[];
    position?: { x: number; y: number };
  },
  editor: Editor,
): boolean {
  try {
    const scriptShape = action.scriptShapeId
      ? editor.getShape(action.scriptShapeId as TLShapeId)
      : undefined;

    const scriptProps = scriptShape?.props as { w: number; title?: string } | undefined;
    const storyboardId = createShapeId();

    // Calculate a sensible initial size based on frame count
    const frameCount = action.frames.length;
    const cols = frameCount <= 4 ? frameCount : frameCount <= 9 ? 3 : 4;
    const rows = Math.ceil(frameCount / cols);
    // Each frame card: ~160px wide, ~180px tall (aspect-video + info area), 8px gap, 48px topbar, 12px padding
    const FRAME_W = 160;
    const FRAME_H = 180;
    const GAP = 8;
    const PADDING = 12;
    const TOPBAR_H = 48;
    const storyW = Math.max(600, cols * FRAME_W + (cols - 1) * GAP + PADDING * 2);
    const storyH = TOPBAR_H + rows * FRAME_H + (rows - 1) * GAP + PADDING * 2;

    let storyX: number;
    let storyY: number;
    if (scriptShape) {
      storyX = scriptShape.x + (scriptProps?.w ?? 400) + 40;
      storyY = scriptShape.y;
    } else {
      const viewport = editor.getViewportPageBounds();
      const center = action.position ?? {
        x: viewport.x + viewport.w / 2,
        y: viewport.y + viewport.h / 2,
      };
      storyX = center.x - storyW / 2;
      storyY = center.y - storyH / 2;
    }

    editor.createShape({
      id: storyboardId,
      type: STORYBOARD_SHAPE_TYPE,
      x: storyX,
      y: storyY,
      props: {
        title: `分镜 — ${scriptProps?.title || "未命名"}`,
        w: storyW,
        h: storyH,
        columnCount: "auto",
        frames: action.frames.map((f) => ({
          id: crypto.randomUUID(),
          order: f.order,
          description: f.description,
          dialogue: f.dialogue,
          shotType: f.shotType,
          characters: [],
          imageUrl: null,
          videoUrl: null,
          status: "idle",
          stale: false,
        })),
      },
    });

    if (scriptShape && action.scriptShapeId) {
      editor.updateShape({
        id: action.scriptShapeId as TLShapeId,
        type: SCRIPT_SHAPE_TYPE,
        props: { isGenerating: false },
      });
    }

    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create storyboard from script:", err);
    return false;
  }
}

export function executeParseScriptError(
  action: { scriptShapeId?: string; error: string },
  editor: Editor,
): boolean {
  try {
    if (action.scriptShapeId) {
      const scriptShape = editor.getShape(action.scriptShapeId as TLShapeId);
      if (scriptShape) {
        editor.updateShape({
          id: action.scriptShapeId as TLShapeId,
          type: SCRIPT_SHAPE_TYPE,
          props: { isGenerating: false },
        });
      }
    }
    toast.error(`分镜生成失败：${action.error || "请重试"}`);
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to handle parse script error:", err);
    return false;
  }
}

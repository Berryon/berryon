/**
 * Script parsing agent actions — creates storyboard shapes from parsed script frames
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_SHAPE_TYPE } from "@/lib/shapes/storyboard/storyboard-types";
import { type Editor, type TLShapeId, createShapeId } from "tldraw";
import { toast } from "sonner";

export function executeParseScriptResult(
  action: {
    scriptShapeId: string;
    frames: { order: number; description: string; dialogue: string; shotType: string }[];
  },
  editor: Editor,
): boolean {
  try {
    const scriptShape = editor.getShape(action.scriptShapeId as TLShapeId);
    if (!scriptShape) {
      console.warn("[Agent] Script shape not found:", action.scriptShapeId);
      return false;
    }

    const scriptProps = scriptShape.props as { w: number; title?: string };
    const storyboardId = createShapeId();

    editor.createShape({
      id: storyboardId,
      type: STORYBOARD_SHAPE_TYPE,
      x: scriptShape.x + scriptProps.w + 40,
      y: scriptShape.y,
      props: {
        title: `分镜 — ${scriptProps.title || "未命名"}`,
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

    editor.updateShape({
      id: action.scriptShapeId as TLShapeId,
      type: SCRIPT_SHAPE_TYPE,
      props: { isGenerating: false },
    });

    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create storyboard from script:", err);
    return false;
  }
}

export function executeParseScriptError(
  action: { scriptShapeId: string; error: string },
  editor: Editor,
): boolean {
  try {
    const scriptShape = editor.getShape(action.scriptShapeId as TLShapeId);
    if (scriptShape) {
      editor.updateShape({
        id: action.scriptShapeId as TLShapeId,
        type: SCRIPT_SHAPE_TYPE,
        props: { isGenerating: false },
      });
    }
    toast.error(`分镜生成失败：${action.error || "请重试"}`);
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to handle parse script error:", err);
    return false;
  }
}

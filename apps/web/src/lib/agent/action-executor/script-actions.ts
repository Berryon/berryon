/**
 * Script parsing agent actions — creates storyboard card shapes from parsed script
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_CARD_TYPE } from "@/lib/shapes/storyboard-card/storyboard-card-types";
import { toast } from "sonner";
import { type Editor, type TLShapeId, createShapeId } from "tldraw";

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
    scriptTitle?: string;
    cards: {
      order: number;
      title?: string;
      description: string;
      dialogue: string;
      shotType: string;
      gridCols?: number;
      gridRows?: number;
      gridLabels?: { row: number; col: number; text: string }[];
    }[];
    position?: { x: number; y: number };
  },
  editor: Editor,
): boolean {
  try {
    const scriptShape = action.scriptShapeId
      ? editor.getShape(action.scriptShapeId as TLShapeId)
      : undefined;

    const scriptProps = scriptShape?.props as { w: number; title?: string } | undefined;

    const CARD_W = 320;
    const CARD_H = 280;
    const GAP = 16;
    const PADDING = 20;
    const FRAME_HEADER = 32;

    const cardCount = action.cards.length;
    const cols = cardCount <= 3 ? cardCount : cardCount <= 8 ? Math.min(cardCount, 4) : 4;
    const rows = Math.ceil(cardCount / cols);

    const frameW = cols * CARD_W + (cols - 1) * GAP + PADDING * 2;
    const frameH = FRAME_HEADER + rows * CARD_H + (rows - 1) * GAP + PADDING * 2;

    let frameX: number;
    let frameY: number;
    if (scriptShape) {
      frameX = scriptShape.x + (scriptProps?.w ?? 400) + 40;
      frameY = scriptShape.y;
    } else {
      const viewport = editor.getViewportPageBounds();
      const center = action.position ?? {
        x: viewport.x + viewport.w / 2,
        y: viewport.y + viewport.h / 2,
      };
      frameX = center.x - frameW / 2;
      frameY = center.y - frameH / 2;
    }

    const frameTitle = action.scriptTitle
      ? `分镜 — ${action.scriptTitle}`
      : `分镜 — ${scriptProps?.title || "未命名"}`;

    const frameId = createShapeId();
    editor.createShape({
      id: frameId,
      type: "frame",
      x: frameX,
      y: frameY,
      props: { w: frameW, h: frameH, name: frameTitle },
    });

    for (const card of action.cards) {
      const col = card.order % cols;
      const row = Math.floor(card.order / cols);
      const cardX = frameX + PADDING + col * (CARD_W + GAP);
      const cardY = frameY + FRAME_HEADER + PADDING + row * (CARD_H + GAP);

      editor.createShape({
        type: STORYBOARD_CARD_TYPE,
        parentId: frameId,
        x: cardX,
        y: cardY,
        props: {
          w: CARD_W,
          h: CARD_H,
          title: card.title || "",
          description: card.description,
          dialogue: card.dialogue,
          shotType: card.shotType,
          gridCols: card.gridCols ?? 1,
          gridRows: card.gridRows ?? 1,
          gridLabels: card.gridLabels ?? [],
          characters: [],
          imageUrl: null,
          videoUrl: null,
          status: "idle",
          stale: false,
          order: card.order,
        },
      });
    }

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
    console.warn("[Agent] Failed to create storyboard cards:", err);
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

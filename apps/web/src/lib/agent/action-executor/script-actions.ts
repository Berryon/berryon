/**
 * Script parsing agent actions — creates storyboard card shapes from parsed script
 */

import { requestCanvasSave } from "@/lib/canvas-events";
import { scriptGeneratingStore } from "@/lib/shapes/script/script-generating-store";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
// TODO: executeParseScriptResult will be removed in Task 3 (delete parse_script agent pipeline)
const STORYBOARD_CARD_TYPE = "storyboard-card" as const;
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

    const cardCount = action.cards.length;
    const cols = cardCount <= 3 ? cardCount : cardCount <= 8 ? Math.min(cardCount, 4) : 4;

    // Grid origin: to the right of script shape, or viewport center
    let originX: number;
    let originY: number;
    if (scriptShape) {
      originX = scriptShape.x + (scriptProps?.w ?? 400) + 40;
      originY = scriptShape.y;
    } else {
      const viewport = editor.getViewportPageBounds();
      const center = action.position ?? {
        x: viewport.x + viewport.w / 2,
        y: viewport.y + viewport.h / 2,
      };
      const rows = Math.ceil(cardCount / cols);
      const totalW = cols * CARD_W + (cols - 1) * GAP;
      const totalH = rows * CARD_H + (rows - 1) * GAP;
      originX = center.x - totalW / 2;
      originY = center.y - totalH / 2;
    }

    const createdIds: TLShapeId[] = [];
    for (const card of action.cards) {
      const col = card.order % cols;
      const row = Math.floor(card.order / cols);
      const cardX = originX + col * (CARD_W + GAP);
      const cardY = originY + row * (CARD_H + GAP);
      const id = createShapeId();

      editor.createShape({
        id,
        type: STORYBOARD_CARD_TYPE as any,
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
        meta: { scriptShapeId: action.scriptShapeId ?? null },
      });
      createdIds.push(id);
    }

    if (action.scriptShapeId) {
      scriptGeneratingStore.stop(action.scriptShapeId as TLShapeId);
    }

    // Select all created cards so user sees them immediately
    editor.select(...createdIds);
    requestCanvasSave();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to create storyboard cards:", err);
    return false;
  }
}

export function executeParseScriptError(
  action: { scriptShapeId?: string; error: string },
  _editor: Editor,
): boolean {
  try {
    if (action.scriptShapeId) {
      scriptGeneratingStore.stop(action.scriptShapeId as TLShapeId);
    }
    toast.error(`分镜生成失败：${action.error || "请重试"}`);
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to handle parse script error:", err);
    return false;
  }
}

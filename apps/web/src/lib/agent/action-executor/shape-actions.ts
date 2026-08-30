/**
 * Basic canvas shape manipulation actions
 */

import { getFittedScriptHeight } from "@/components/canvas/script-auto-height";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import type { Editor, createShapeId } from "tldraw";

const AGENT_MOVE_VIEWPORT_INSET = 96;

export function getShapeByAgentId(editor: Editor, shapeId: string) {
  const direct = editor.getShape(shapeId as ReturnType<typeof createShapeId>);
  if (direct || shapeId.startsWith("shape:")) return direct;
  return editor.getShape(`shape:${shapeId}` as ReturnType<typeof createShapeId>);
}

export async function executeMoveShape(
  action: { shapeId: string; x: number; y: number },
  editor: Editor,
): Promise<boolean> {
  try {
    const shape = getShapeByAgentId(editor, action.shapeId);
    if (!shape) {
      console.warn("[Agent] Shape not found for move:", action.shapeId);
      return false;
    }

    const previousViewport = editor.getViewportPageBounds();
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      x: action.x,
      y: action.y,
    });
    const movedBounds = editor.getShapePageBounds(shape.id);
    if (movedBounds && !previousViewport.contains(movedBounds)) {
      editor.zoomToBounds(previousViewport.clone().union(movedBounds), {
        inset: AGENT_MOVE_VIEWPORT_INSET,
        animation: { duration: 220 },
      });
    }
    await requestCanvasSaveAndWait();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to move shape:", err);
    return false;
  }
}

export async function executeDeleteShape(
  action: { shapeId: string },
  editor: Editor,
): Promise<boolean> {
  try {
    const shape = getShapeByAgentId(editor, action.shapeId);
    if (!shape) {
      console.warn("[Agent] Shape not found for delete:", action.shapeId);
      return false;
    }

    editor.deleteShape(shape.id);
    await requestCanvasSaveAndWait();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to delete shape:", err);
    return false;
  }
}

export function executeSelectShape(action: { shapeIds: string[] }, editor: Editor): boolean {
  try {
    // Filter to only valid existing shape IDs
    const validIds = action.shapeIds
      .map((id) => getShapeByAgentId(editor, id)?.id)
      .filter((id): id is ReturnType<typeof createShapeId> => Boolean(id));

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

export async function executeArrangeShapes(
  action: {
    layout: string;
    positions: { shapeId: string; x: number; y: number; w?: number; h?: number }[];
    fitContent?: boolean;
    includeSuperseded?: boolean;
  },
  editor: Editor,
): Promise<boolean> {
  try {
    const targets = action.positions.flatMap((pos) => {
      const shape = getShapeByAgentId(editor, pos.shapeId);
      return shape ? [{ pos, shape }] : [];
    });
    if (targets.length === 0 || targets.length !== action.positions.length) {
      console.warn("[Agent] Arrange aborted because one or more shapes were not found");
      return false;
    }
    if (
      targets.some(
        ({ pos, shape }) =>
          (pos.w === undefined) !== (pos.h === undefined) ||
          (pos.w !== undefined &&
            (typeof (shape.props as { w?: unknown }).w !== "number" ||
              typeof (shape.props as { h?: unknown }).h !== "number")),
      )
    ) {
      console.warn("[Agent] Arrange aborted because one or more shapes cannot be resized");
      return false;
    }
    const targetIds = new Set(targets.map(({ shape }) => shape.id));
    for (const shape of editor.getCurrentPageShapes()) {
      const meta = (shape.meta ?? {}) as {
        supersededByShapeId?: unknown;
        showSuperseded?: unknown;
      };
      if (typeof meta.supersededByShapeId !== "string") continue;
      editor.updateShape({
        id: shape.id,
        type: shape.type,
        meta: sanitizeSerializableMeta({
          ...meta,
          showSuperseded:
            action.includeSuperseded === true && targetIds.has(shape.id) ? true : undefined,
        }),
      });
    }
    for (const { pos, shape } of targets) {
      editor.updateShape({
        id: shape.id,
        type: shape.type,
        x: pos.x,
        y: pos.y,
        ...(pos.w !== undefined && pos.h !== undefined ? { props: { w: pos.w, h: pos.h } } : {}),
      });
    }
    const scriptTargets = action.fitContent
      ? targets.filter(({ shape }) => shape.type === "script")
      : [];
    if (scriptTargets.length > 0) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      for (const { shape } of scriptTargets) {
        const fittedHeight = readFittedScriptHeight(shape.id);
        if (fittedHeight === undefined) continue;
        editor.updateShape({
          id: shape.id,
          type: shape.type,
          props: { h: fittedHeight },
        });
      }
    }
    await requestCanvasSaveAndWait();
    return true;
  } catch (err) {
    console.warn("[Agent] Failed to arrange shapes:", err);
    return false;
  }
}

function readFittedScriptHeight(shapeId: string): number | undefined {
  if (typeof document === "undefined") return undefined;
  const root = document.getElementById(shapeId);
  const header = root?.querySelector<HTMLElement>("[data-script-header]");
  const content = root?.querySelector<HTMLElement>("[data-script-content]");
  const editor = content?.querySelector<HTMLElement>(".ProseMirror");
  if (!root || !header || !content || !editor) return undefined;
  const contentStyle = getComputedStyle(content);
  const rootStyle = getComputedStyle(root);
  const padding =
    Number.parseFloat(contentStyle.paddingTop) + Number.parseFloat(contentStyle.paddingBottom);
  const border =
    Number.parseFloat(rootStyle.borderTopWidth) + Number.parseFloat(rootStyle.borderBottomWidth);
  return getFittedScriptHeight(header.clientHeight, editor.scrollHeight, padding, border);
}

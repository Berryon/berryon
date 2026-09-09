import { type AspectRatio, getDefaultGptImage2Dimensions } from "@repo/shared";
import {
  createShapeId,
  DefaultColorStyle,
  type Editor,
  type TLFrameShape,
  type TLShape,
} from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "./canvas-events";
import { findNonOverlappingPosition } from "./canvas-position";
import { sanitizeSerializableMeta } from "./generation-binding";

export const SKETCH_EDIT_EVENT = "canvas:editSketch";

export const SKETCH_RATIOS = ["1:1", "4:5", "16:9"] as const satisfies readonly AspectRatio[];
export const SKETCH_MODELS = ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"] as const;

export function isSketchBoard(shape: TLShape | undefined): shape is TLFrameShape {
  return shape?.type === "frame" && shape.meta.sketchBoard === true;
}

export function getSketchDimensions(width: number, height: number) {
  const ratio = SKETCH_RATIOS.reduce((best, candidate) => {
    const value = (key: string) => {
      const [w, h] = key.split(":").map(Number);
      return w / h;
    };
    return Math.abs(Math.log(width / height / value(candidate))) <
      Math.abs(Math.log(width / height / value(best)))
      ? candidate
      : best;
  });
  return { aspectRatio: ratio, ...getDefaultGptImage2Dimensions(ratio)! };
}

export function createSketchBoard(editor: Editor) {
  const id = createShapeId();
  const position = findNonOverlappingPosition(editor, [], 640, 640);
  editor.markHistoryStoppingPoint("create-sketch-board");
  editor.createShape<TLFrameShape>({
    id,
    type: "frame",
    ...position,
    props: { w: 640, h: 640, name: i18n.t("canvas:sketchBoard.title") },
    meta: sanitizeSerializableMeta({
      sketchBoard: true,
      sketchPrompt: "",
      sketchModel: SKETCH_MODELS[0],
    }),
  });
  editor.select(id);
  editor.setStyleForNextShapes(DefaultColorStyle, "black");
  editor.setCurrentTool("select");
  queueMicrotask(() => window.dispatchEvent(new CustomEvent(SKETCH_EDIT_EVENT, { detail: id })));
  editor.focus();
  requestCanvasSave();
  return id;
}

export async function renderSketchBoard(editor: Editor, board: TLFrameShape) {
  const ids = [...editor.getShapeAndDescendantIds([board.id])].filter((id) => id !== board.id);
  if (!ids.length) throw new Error(i18n.t("canvas:sketchBoard.empty"));
  const bounds = editor.getShapePageBounds(board.id);
  if (!bounds) throw new Error(i18n.t("canvas:sketchBoard.failed"));
  // Export only this frame's descendants, clipped to its boundary. The returned
  // file is an immutable reference even if the user continues drawing afterward.
  const { blob } = await editor.toImage(ids, {
    format: "png",
    bounds,
    padding: 0,
    background: true,
    pixelRatio: 1024 / Math.max(bounds.w, bounds.h),
  });
  return new File([blob], "sketch.png", { type: "image/png" });
}

import type { Editor, TLShapeId } from "tldraw";
import {
  type PlaceholderDraftMeta,
  type PlaceholderMediaType,
  getNextPlaceholderDraftState,
  getResizedPlaceholderFrame,
} from "./placeholder-layout";
import { safeUpdateShape } from "./safe-tldraw";

export const resizePlaceholderShape = (
  editor: Editor,
  shapeId: string,
  options: {
    aspectRatio: string;
    mediaType?: PlaceholderMediaType;
    baseSize?: number;
    requestedWidth?: number;
    requestedHeight?: number;
  },
): void => {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return;

  const frame = getResizedPlaceholderFrame(
    {
      x: shape.x,
      y: shape.y,
      w: (shape.props as { w: number }).w,
      h: (shape.props as { h: number }).h,
    },
    {
      aspectRatio: options.aspectRatio,
      mediaType: options.mediaType ?? "image",
      baseSize: options.baseSize,
    },
  );

  safeUpdateShape(editor, {
    id: shape.id,
    type: "image",
    x: frame.x,
    y: frame.y,
    props: {
      w: frame.w,
      h: frame.h,
    },
  });
};

export const syncDraftPlaceholderAspectRatio = (
  editor: Editor,
  shapeId: string,
  options: {
    aspectRatio: string;
    mediaType?: PlaceholderMediaType;
    baseSize?: number;
    requestedWidth?: number;
    requestedHeight?: number;
  },
): void => {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return;

  const next = getNextPlaceholderDraftState(
    {
      frame: {
        x: shape.x,
        y: shape.y,
        w: (shape.props as { w: number }).w,
        h: (shape.props as { h: number }).h,
      },
      meta: shape.meta as PlaceholderDraftMeta | undefined,
    },
    {
      aspectRatio: options.aspectRatio,
      mediaType: options.mediaType ?? "image",
      baseSize: options.baseSize,
      requestedWidth: options.requestedWidth,
      requestedHeight: options.requestedHeight,
    },
  );

  safeUpdateShape(editor, {
    id: shape.id,
    type: "image",
    x: next.frame.x,
    y: next.frame.y,
    props: {
      w: next.frame.w,
      h: next.frame.h,
    },
    meta: next.meta,
  });
};

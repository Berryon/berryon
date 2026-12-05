import type { Editor, TLImageShape, TLShapeId, TLVideoShape } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import type { CanvasMediaTarget } from "./canvas-media-session";

export function getCanvasMediaTarget(editor: Editor, shapeId: TLShapeId): CanvasMediaTarget | null {
  const shape = editor.getShape(shapeId);
  if (!shape || (shape.type !== "image" && shape.type !== "video")) return null;
  const meta = shape.meta as ImageMeta;
  if (["draft", "generating", "decomposing", "uploading"].includes(meta.source ?? "")) return null;
  const mediaShape = shape as TLImageShape | TLVideoShape;
  const asset = mediaShape.props.assetId ? editor.getAsset(mediaShape.props.assetId) : undefined;
  const src = asset?.props.src || (shape.type === "video" ? meta.videoUrl : null);
  if (!src) return null;
  return {
    shapeId,
    assetId: mediaShape.props.assetId,
    src,
    kind: shape.type,
    label: meta.name || "",
    durationHint: meta.duration,
  };
}

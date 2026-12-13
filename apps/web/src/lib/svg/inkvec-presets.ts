import { createShapeId, type Editor, type TLImageShape, type TLShapeId } from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { fitPlacedSize } from "@/lib/canvas-placement-size";
import { sanitizeMeta } from "@/lib/image-assets/sanitize";
import { safeCreateShape } from "@/lib/safe-tldraw";
import { SVG_SHAPE_TYPE } from "@/lib/shapes/svg/svg-shape-util";
import { sanitizeSvgDocument } from "./svg-sanitize";

export {
  buildInkvecOptions,
  enforceMonochromeSvg,
  INKVEC_ASSETS,
  INKVEC_VENDOR_BASE_URL,
  type InkvecPresetId,
  type InkvecRequest,
  isAnimatedImageBlob,
  isAnimatedImageBytes,
} from "./inkvec-options";

export function inspectVectorizedSvg(svgText: string) {
  return {
    pathCount:
      svgText.match(/<(?:path|rect|circle|ellipse|polygon|polyline|line)(?=[\s/>])/gi)?.length ?? 0,
    byteSize: new TextEncoder().encode(svgText).byteLength,
  };
}

export function placeVectorizedSvgOnCanvas({
  editor,
  sourceShapeId,
  svgText,
  baseName,
}: {
  editor: Editor;
  sourceShapeId: TLShapeId;
  svgText: string;
  baseName: string;
}) {
  const sanitized = sanitizeSvgDocument(svgText);
  if (!sanitized) throw new Error("INVALID_SVG");
  const source = editor.getShape<TLImageShape>(sourceShapeId);
  const { width, height } =
    source?.type === "image" && source.props.w > 0 && source.props.h > 0
      ? { width: source.props.w, height: source.props.h }
      : fitPlacedSize(sanitized, 420);
  const position = placePlaceholderNextToShape(editor, sourceShapeId, `${width}:${height}`, {
    size: { width, height },
  });
  editor.markHistoryStoppingPoint?.("place-vectorized-svg");
  const shapeId = createShapeId();
  if (
    !safeCreateShape(
      editor,
      {
        id: shapeId,
        type: SVG_SHAPE_TYPE,
        x: position.x,
        y: position.y - height / 2,
        props: { w: width, h: height, svgText: sanitized.svgText, name: baseName },
        meta: sanitizeMeta({
          source: "uploaded",
          naturalWidth: sanitized.width,
          naturalHeight: sanitized.height,
        }),
      },
      false,
    ) ||
    !editor.getShape(shapeId)
  )
    throw new Error("CREATE_SVG_FAILED");
  editor.select(shapeId);
  requestCanvasSave();
  return shapeId;
}

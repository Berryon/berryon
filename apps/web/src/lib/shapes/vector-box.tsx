import { type EditableLayer, editableVectorLayerSchema, roundedRectPath } from "@repo/shared";
import type { CSSProperties } from "react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  resizeBox,
  T,
  type TLBaseShape,
  type TLResizeInfo,
} from "tldraw";
import { z } from "zod";

// Persisted canvas lengths are scaled from the provider's bounded source-pixel values.
const canvasRadius = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const canvasVectorStyleSchema = editableVectorLayerSchema.extend({
  borderRadius: canvasRadius.default(0),
  borderRadiusCorners: z.tuple([canvasRadius, canvasRadius, canvasRadius, canvasRadius]).optional(),
});

export type VectorBoxShape = TLBaseShape<"vector-box", { w: number; h: number }>;
export function getVectorStyle(shape: Pick<VectorBoxShape, "meta">) {
  const result = canvasVectorStyleSchema.safeParse(shape.meta.editable);
  return result.success ? result.data : editableVectorLayerSchema.parse({ kind: "vector" });
}
export function vectorBoxStyle(layer: Extract<EditableLayer, { kind: "vector" }>): CSSProperties {
  const gradient = layer.gradient;
  const stops = gradient?.stops.map((stop) => `${stop.color} ${stop.offset * 100}%`).join(", ");
  const shadow = layer.shadow;
  let backgroundImage: string | undefined;
  if (gradient) {
    const direction = gradient.kind === "linear" ? `${gradient.angle}deg` : "ellipse at center";
    backgroundImage = `${gradient.kind}-gradient(${direction}, ${stops})`;
  }
  return {
    width: "100%",
    height: "100%",
    backgroundColor: layer.color,
    backgroundImage,
    borderRadius:
      layer.borderRadiusCorners?.map((radius) => `${radius}px`).join(" ") ?? layer.borderRadius,
    border: `${layer.borderWidth}px solid ${layer.borderColor}`,
    boxSizing: "border-box",
    boxShadow: shadow
      ? `${shadow.inset ? "inset " : ""}${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${shadow.color}`
      : undefined,
  };
}
export function vectorBoxOutline(
  { w, h }: VectorBoxShape["props"],
  style: Extract<EditableLayer, { kind: "vector" }>,
) {
  return style.borderRadiusCorners ? (
    <path d={roundedRectPath(w, h, style.borderRadiusCorners)} />
  ) : (
    <rect width={w} height={h} rx={style.borderRadius} />
  );
}

export class VectorBoxShapeUtil extends BaseBoxShapeUtil<VectorBoxShape> {
  static override type = "vector-box" as const;
  static override props = { w: T.positiveNumber, h: T.positiveNumber };
  getDefaultProps() {
    return { w: 100, h: 100 };
  }
  component(shape: VectorBoxShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h }}>
        <div style={vectorBoxStyle(getVectorStyle(shape))} />
      </HTMLContainer>
    );
  }
  indicator(shape: VectorBoxShape) {
    return vectorBoxOutline(shape.props, getVectorStyle(shape));
  }
  override toSvg(shape: VectorBoxShape) {
    const shadow = getVectorStyle(shape).shadow;
    const padding = shadow
      ? Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.blur * 3 + Math.abs(shadow.spread)
      : 0;
    return (
      <foreignObject
        x={-padding}
        y={-padding}
        width={shape.props.w + padding * 2}
        height={shape.props.h + padding * 2}
      >
        <div
          style={{
            padding,
            width: shape.props.w + padding * 2,
            height: shape.props.h + padding * 2,
          }}
        >
          <div
            style={{
              ...vectorBoxStyle(getVectorStyle(shape)),
              width: shape.props.w,
              height: shape.props.h,
            }}
          />
        </div>
      </foreignObject>
    );
  }
  override onResize(shape: VectorBoxShape, info: TLResizeInfo<VectorBoxShape>) {
    return resizeBox(shape, info);
  }
}

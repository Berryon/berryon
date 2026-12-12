import { memo } from "react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  resizeBox,
  T,
  type TLBaseShape,
  type TLResizeInfo,
  useEditor,
  useValue,
} from "tldraw";
import { applySvgColorOverrides } from "@/lib/svg/svg-palette";

export const SVG_SHAPE_TYPE = "svg" as const;

export type SvgShape = TLBaseShape<
  typeof SVG_SHAPE_TYPE,
  {
    w: number;
    h: number;
    svgText: string;
    name: string;
  }
>;

const HEADER_FONT_SIZE = "calc(11px * var(--canvas-inv-zoom, 1))";
const HEADER_PAD_X = "calc(2px * var(--canvas-inv-zoom, 1))";
const HEADER_PAD_BOTTOM = "calc(4px * var(--canvas-inv-zoom, 1))";
const BADGE_PAD_X = "calc(5px * var(--canvas-inv-zoom, 1))";
const BADGE_PAD_Y = "calc(1px * var(--canvas-inv-zoom, 1))";
const BADGE_RADIUS = "calc(4px * var(--canvas-inv-zoom, 1))";
const GAP_SIZE = "calc(6px * var(--canvas-inv-zoom, 1))";

const SvgHeaderLabel = memo(function SvgHeaderLabel({ shape }: { shape: SvgShape }) {
  const editor = useEditor();
  const isSelected = useValue(
    "svg selected",
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const isHovered = useValue("svg hovered", () => editor.getHoveredShapeId() === shape.id, [
    editor,
    shape.id,
  ]);
  const meta = shape.meta as Record<string, unknown> | undefined;
  const naturalW = typeof meta?.naturalWidth === "number" ? Math.round(meta.naturalWidth) : null;
  const naturalH = typeof meta?.naturalHeight === "number" ? Math.round(meta.naturalHeight) : null;
  const showDetails = isSelected || isHovered;
  if (meta?.source === "decomposed-layer" && !showDetails) return null;
  const dims = naturalW && naturalH ? `${naturalW} × ${naturalH}` : null;

  return (
    <div
      style={{
        position: "absolute",
        bottom: "100%",
        left: 0,
        right: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        paddingLeft: HEADER_PAD_X,
        paddingRight: HEADER_PAD_X,
        paddingBottom: HEADER_PAD_BOTTOM,
        pointerEvents: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: GAP_SIZE, minWidth: 0 }}>
        <span
          style={{
            fontSize: HEADER_FONT_SIZE,
            lineHeight: 1.2,
            paddingLeft: BADGE_PAD_X,
            paddingRight: BADGE_PAD_X,
            paddingTop: BADGE_PAD_Y,
            paddingBottom: BADGE_PAD_Y,
            borderRadius: BADGE_RADIUS,
            fontWeight: 600,
            letterSpacing: "0.04em",
            backgroundColor: "rgba(16, 185, 129, 0.16)",
            color: "#34d399",
            border: "1px solid rgba(16, 185, 129, 0.35)",
            flexShrink: 0,
          }}
        >
          SVG
        </span>
        <span
          style={{
            fontSize: HEADER_FONT_SIZE,
            color: isSelected ? "rgba(255,255,255,0.96)" : "var(--color-text-3)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {shape.props.name || "Vector"}
        </span>
      </div>
      {showDetails && dims && (
        <span
          style={{
            fontSize: HEADER_FONT_SIZE,
            color: "var(--color-text-3)",
            flexShrink: 0,
            marginLeft: GAP_SIZE,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {dims}
        </span>
      )}
    </div>
  );
});

export class SvgShapeUtil extends BaseBoxShapeUtil<SvgShape> {
  static override type = SVG_SHAPE_TYPE;
  static override props = {
    w: T.positiveNumber,
    h: T.positiveNumber,
    svgText: T.string,
    name: T.string,
  };

  getDefaultProps(): SvgShape["props"] {
    return {
      w: 240,
      h: 240,
      svgText: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>',
      name: "Vector SVG",
    };
  }

  component(shape: SvgShape) {
    const rawOverrides = (shape.meta as Record<string, unknown> | undefined)?.colorOverrides;
    const overrides =
      rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)
        ? (rawOverrides as Record<string, string>)
        : undefined;
    const effectiveSvg = applySvgColorOverrides(shape.props.svgText, overrides);
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(effectiveSvg)}`;

    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h, overflow: "visible" }}>
        <SvgHeaderLabel shape={shape} />
        <img
          src={dataUri}
          alt={shape.props.name || "Vector SVG"}
          draggable={false}
          className="block h-full w-full select-none pointer-events-none"
        />
        {/* cdn-image-ok: local data:image/svg+xml URI */}
      </HTMLContainer>
    );
  }

  indicator(shape: SvgShape) {
    return <rect width={shape.props.w} height={shape.props.h} />;
  }

  override toSvg(shape: SvgShape) {
    const rawOverrides = (shape.meta as Record<string, unknown> | undefined)?.colorOverrides;
    const overrides =
      rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)
        ? (rawOverrides as Record<string, string>)
        : undefined;
    const effectiveSvg = applySvgColorOverrides(shape.props.svgText, overrides);
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(effectiveSvg)}`;
    return (
      <image
        href={dataUri}
        width={shape.props.w}
        height={shape.props.h}
        preserveAspectRatio="none"
      />
    );
  }

  override onResize(shape: SvgShape, info: TLResizeInfo<SvgShape>) {
    return resizeBox(shape, info);
  }
}

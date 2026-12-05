import { BRAND_FONTS, getBrandFont } from "@repo/shared";
import type { CSSProperties } from "react";
import {
  createComputedCache,
  type Editor,
  RichTextLabel,
  renderHtmlFromRichText,
  renderHtmlFromRichTextForMeasurement,
  type SvgExportContext,
  TextShapeUtil,
  type TLFontFace,
  type TLTextShape,
} from "tldraw";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { defaultTextLayout, getTextLayout, supportedWeight } from "./text-layout";

// Stable face identities let the existing FontManager load, track, and embed them.
const faces = new Map(
  BRAND_FONTS.map((font) => [
    font.id,
    {
      family: font.cssFamily,
      src: { url: font.url, format: "woff2" },
      weight: font.weight,
    } satisfies TLFontFace,
  ]),
);
const sizes = createComputedCache(
  "berryon text dimensions",
  (editor: Editor, shape: TLTextShape) => {
    editor.fonts.trackFontsForShape(shape);
    const layout = getTextLayout(shape)!;
    const result = editor.textMeasure.measureHtml(
      renderHtmlFromRichTextForMeasurement(editor, shape.props.richText),
      {
        fontFamily: `"${getBrandFont(layout.fontId)!.cssFamily}", "${getBrandFont("noto-sans-sc")!.cssFamily}"`,
        fontSize: layout.fontSize,
        fontWeight: String(supportedWeight(layout.fontId, layout.fontWeight)),
        fontStyle: layout.italic ? "italic" : "normal",
        lineHeight: layout.lineHeight,
        maxWidth: shape.props.autoSize || layout.noWrap ? null : Math.max(16, shape.props.w),
        padding: "0px",
        otherStyles: { letterSpacing: `${layout.letterSpacing}px`, fontSynthesis: "none" },
      },
    );
    return {
      width: shape.props.autoSize ? Math.max(16, result.w + 1) : Math.max(16, shape.props.w),
      height: Math.max(layout.boxHeight ?? 0, layout.fontSize * layout.lineHeight, result.h),
    };
  },
);

function layoutStyle(shape: TLTextShape): CSSProperties {
  const layout = getTextLayout(shape)!;
  return {
    fontFamily: `"${getBrandFont(layout.fontId)!.cssFamily}", "${getBrandFont("noto-sans-sc")!.cssFamily}"`,
    fontWeight: supportedWeight(layout.fontId, layout.fontWeight),
    fontStyle: layout.italic ? "italic" : "normal",
    textDecoration: layout.underline ? "underline" : undefined,
    textTransform: layout.uppercase ? "uppercase" : undefined,
    fontSynthesis: "none",
    letterSpacing: layout.letterSpacing,
    WebkitTextStroke: `${layout.strokeWidth}px ${layout.strokeColor}`,
    paintOrder: "stroke fill",
    textShadow: layout.shadowBlur ? `0 2px ${layout.shadowBlur}px #000000` : "none",
  };
}

/** Keep native text identity, tool, rich-text editing, resize and history. Old text remains unchanged. */
export class BerryonTextShapeUtil extends TextShapeUtil {
  override onBeforeCreate(shape: TLTextShape) {
    if (this.getText(shape).trim() && !shape.meta.textLayout) return shape;
    return {
      ...shape,
      meta: sanitizeSerializableMeta({
        ...shape.meta,
        textLayout: shape.meta.textLayout ?? defaultTextLayout,
      }),
    };
  }
  override getMinDimensions(shape: TLTextShape) {
    return getTextLayout(shape) ? sizes.get(this.editor, shape.id)! : super.getMinDimensions(shape);
  }
  override getFontFaces(shape: TLTextShape) {
    const layout = getTextLayout(shape);
    if (!layout) return super.getFontFaces(shape);
    return [...new Set([faces.get(layout.fontId)!, faces.get("noto-sans-sc")!])];
  }
  override component(shape: TLTextShape) {
    const layout = getTextLayout(shape);
    if (!layout) return super.component(shape);
    const { width, height } = this.getMinDimensions(shape);
    return (
      <RichTextLabel
        shapeId={shape.id}
        type="text"
        classNamePrefix="berryon-layout-text"
        font={shape.props.font}
        fontSize={layout.fontSize}
        lineHeight={layout.lineHeight}
        align={shape.props.textAlign}
        verticalAlign={layout.verticalAlign}
        richText={shape.props.richText}
        labelColor={layout.color}
        isSelected={this.editor.getOnlySelectedShapeId() === shape.id}
        textWidth={width}
        textHeight={height}
        wrap={!layout.noWrap}
        style={{
          ...layoutStyle(shape),
          transform: `scale(${shape.props.scale})`,
          transformOrigin: "top left",
        }}
      />
    );
  }
  override toSvg(shape: TLTextShape, ctx: SvgExportContext) {
    const layout = getTextLayout(shape);
    if (!layout) return super.toSvg(shape, ctx);
    const { width, height } = this.getMinDimensions(shape);
    const padding = layout.strokeWidth + layout.shadowBlur * 2;
    return (
      <foreignObject
        x={-padding}
        y={-padding}
        width={width + padding * 2}
        height={height + padding * 2}
        className="tl-export-embed-styles tl-rich-text"
      >
        <div
          style={{
            padding,
            width: width + padding * 2,
            height: height + padding * 2,
            display: "flex",
            alignItems: ({ start: "flex-start", middle: "center", end: "flex-end" } as const)[
              layout.verticalAlign
            ],
          }}
        >
          <div
            style={{
              ...layoutStyle(shape),
              width,
              fontSize: layout.fontSize,
              lineHeight: layout.lineHeight,
              color: layout.color,
              textAlign: shape.props.textAlign === "middle" ? "center" : shape.props.textAlign,
              whiteSpace: layout.noWrap ? "pre" : "pre-wrap",
              overflowWrap: "break-word",
            }}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: tldraw serializes its validated rich-text schema, not raw user HTML
            dangerouslySetInnerHTML={{
              __html: renderHtmlFromRichText(this.editor, shape.props.richText),
            }}
          />
        </div>
      </foreignObject>
    );
  }
  override onBeforeUpdate(previous: TLTextShape, next: TLTextShape) {
    if (!getTextLayout(next)) return super.onBeforeUpdate(previous, next);
    // Native auto-size correction measures the four built-in fonts; our geometry measures the chosen font.
    return;
  }
}

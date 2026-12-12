import { BRAND_FONTS, type DecomposedLayer, type LayerMetadata } from "@repo/shared";
import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLImageShape,
  type TLPageId,
  type TLShapeId,
  toRichText,
} from "tldraw";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { SVG_SHAPE_TYPE } from "@/lib/shapes/svg/svg-shape-util";
import { defaultTextLayout, supportedWeight } from "@/lib/shapes/text/text-layout";
import { sanitizeSvgDocument } from "@/lib/svg/svg-sanitize";

export { pickTopSubjectLayer, sortLayersForCreation } from "./decompose-layer-utils";

function scaledVectorStyle(
  style: NonNullable<LayerMetadata["imageStyle"]>,
  scaleX: number,
  scaleY: number,
) {
  return {
    ...style,
    borderRadius: style.borderRadius * scaleX,
    borderRadiusCorners: style.borderRadiusCorners?.map((radius) => radius * scaleX),
    borderWidth: style.borderWidth * scaleX,
    shadow: style.shadow
      ? {
          ...style.shadow,
          x: style.shadow.x * scaleX,
          y: style.shadow.y * scaleY,
          blur: style.shadow.blur * scaleX,
          spread: style.shadow.spread * scaleX,
        }
      : undefined,
  };
}

/** Place a semantic layer using the source canvas coordinate space. */
export function createDecomposedLayerShape(
  editor: Editor,
  layer: DecomposedLayer,
  pos: { x: number; y: number },
  sourceW: number,
  sourceH: number,
  decompositionSourceId: string | undefined,
  metadata?: LayerMetadata,
  imageDimensions?: { width?: number; height?: number },
  canvasTarget?: { shapeId?: TLShapeId; pageId: TLPageId; taskId?: string },
): TLShapeId {
  const bounds = metadata?.layoutBounds;
  const scaleX = sourceW / (metadata?.canvasSize?.width ?? sourceW);
  const scaleY = sourceH / (metadata?.canvasSize?.height ?? sourceH);
  const layerW = Math.max(1, bounds ? bounds.width * scaleX : layer.bbox.w * sourceW);
  const layerH = Math.max(1, bounds ? bounds.height * scaleY : layer.bbox.h * sourceH);
  const layerX = pos.x + (bounds ? bounds.x * scaleX : layer.bbox.x * sourceW);
  const layerY = pos.y + (bounds ? bounds.y * scaleY : layer.bbox.y * sourceH);

  const layerShapeId = canvasTarget?.shapeId ?? createShapeId();
  const meta = {
    source: "decomposed-layer",
    layerType: layer.type,
    layerIndex: layer.index,
    decompositionSourceId,
    decompositionTaskId: canvasTarget?.taskId,
    name: metadata?.name,
    description: metadata?.description,
    originalLayerUrl: layer.r2Url,
    editable: metadata?.editable,
    canvasSize: metadata?.canvasSize,
    imageFit: metadata?.imageFit,
    textMode: metadata?.textMode,
    imageStyle: metadata?.imageStyle
      ? scaledVectorStyle(metadata.imageStyle, scaleX, scaleY)
      : undefined,
  };
  const placement = {
    id: layerShapeId,
    parentId: canvasTarget?.pageId ?? editor.getCurrentPageId(),
    x: layerX,
    y: layerY,
    opacity: metadata?.hidden ? 0 : 1,
  };
  const editable = metadata?.editable;
  if (editable?.kind === "text" && metadata?.textMode !== "svg") {
    const sourceFamily = editable.fontFamily.toLowerCase();
    const exact = BRAND_FONTS.find((font) =>
      sourceFamily
        .split(",")
        .some((family) => family.trim().replace(/["']/g, "") === font.familyName.toLowerCase()),
    );
    const fontId = exact?.id ?? (/\p{Script=Han}/u.test(editable.text) ? "noto-sans-sc" : "inter");
    const scale = sourceW / (metadata?.canvasSize?.width ?? sourceW);
    const textLayout = {
      ...defaultTextLayout,
      fontId,
      boxHeight: layerH / scale,
      noWrap: editable.noWrap,
      verticalAlign: ({ "flex-start": "start", center: "middle", "flex-end": "end" } as const)[
        editable.alignY
      ],
      fontSize: editable.fontSize,
      fontWeight: supportedWeight(fontId, editable.fontWeight),
      lineHeight: editable.lineHeight,
      letterSpacing: editable.letterSpacing,
      color: editable.color.slice(0, 7),
      italic: editable.italic,
      underline: editable.underline,
      uppercase: editable.uppercase,
    };
    let textAlign = editable.textAlign;
    if (textAlign === "left" && editable.alignX !== "flex-start")
      textAlign = editable.alignX === "center" ? "center" : "right";
    const textOpacity =
      editable.color.length === 9 ? Number.parseInt(editable.color.slice(7), 16) / 255 : 1;
    editor.createShape({
      ...placement,
      type: "text",
      opacity: placement.opacity * textOpacity,
      props: {
        richText: toRichText(editable.text),
        w: layerW / scale,
        autoSize: false,
        scale,
        textAlign: ({ left: "start", center: "middle", right: "end" } as const)[textAlign],
      },
      meta: sanitizeSerializableMeta({
        ...meta,
        textLayout,
        sourceFontFamily: editable.fontFamily,
        fontApproximation: !exact,
        layerVisibleOpacity: textOpacity,
      }),
    });
    return layerShapeId;
  }
  if (editable?.kind === "vector") {
    editor.createShape({
      ...placement,
      type: "vector-box",
      props: { w: layerW, h: layerH },
      meta: sanitizeSerializableMeta({
        ...meta,
        editable: scaledVectorStyle(editable, scaleX, scaleX),
      }),
    });
    return layerShapeId;
  }
  if (editable?.kind === "svg") {
    const sanitized = sanitizeSvgDocument(editable.svgText);
    if (sanitized) {
      editor.createShape({
        ...placement,
        type: SVG_SHAPE_TYPE,
        props: {
          w: layerW,
          h: layerH,
          svgText: sanitized.svgText,
          name: metadata?.name || "Vector Layer",
        },
        meta: sanitizeSerializableMeta({
          ...meta,
          naturalWidth: sanitized.width,
          naturalHeight: sanitized.height,
        }),
      });
      return layerShapeId;
    }
  }
  const mimeType = "image/png";
  const ext = "png";

  let imageW = layerW;
  let imageH = layerH;
  let crop: TLImageShape["props"]["crop"] = null;
  const fit = metadata?.imageFit;
  const naturalW = imageDimensions?.width ?? layerW;
  const naturalH = imageDimensions?.height ?? layerH;
  if (fit && naturalW > 0 && naturalH > 0 && !(metadata?.imageStyle && fit.fit === "contain")) {
    const xAlign = { left: 0, center: 0.5, right: 1 }[fit.positionX];
    const yAlign = { top: 0, center: 0.5, bottom: 1 }[fit.positionY];
    const ratios = [layerW / naturalW, layerH / naturalH];
    if (fit.fit === "contain") {
      const scale = Math.min(...ratios);
      imageW = naturalW * scale;
      imageH = naturalH * scale;
      placement.x += (layerW - imageW) * xAlign;
      placement.y += (layerH - imageH) * yAlign;
    } else {
      const scale = Math.max(...ratios);
      const visibleW = layerW / (naturalW * scale);
      const visibleH = layerH / (naturalH * scale);
      const x = (1 - visibleW) * xAlign;
      const y = (1 - visibleH) * yAlign;
      crop = { topLeft: { x, y }, bottomRight: { x: x + visibleW, y: y + visibleH } };
    }
  }

  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: `${layer.type}-layer.${ext}`,
        src: layer.r2Url,
        w: naturalW,
        h: naturalH,
        mimeType,
        isAnimated: false,
      },
      meta: {},
    },
  ]);

  editor.createShape({
    ...placement,
    type: "image",
    props: { assetId, w: imageW, h: imageH, crop },
    meta: sanitizeSerializableMeta(meta),
  });

  return layerShapeId;
}

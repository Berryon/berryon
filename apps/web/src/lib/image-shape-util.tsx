/**
 * Custom ImageShapeUtil that extends tldraw's default ImageShapeUtil.
 * Adds a name label above images when meta.name is set.
 * Images without a name render with the default tldraw behavior.
 */

import { type EditableLayer, layerMetadataSchema, roundedRectPath } from "@repo/shared";
import type { SvgExportContext, TLImageShape } from "tldraw";
import { HTMLContainer, ImageShapeUtil, useEditor, useReadonly } from "tldraw";
import { CanvasMediaSurface } from "@/components/canvas/canvas-media-surface";
import { usesNativeImageEditing } from "@/components/canvas/media-interaction-policy";
import { MediaLabel } from "@/components/canvas/media-label";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { CdnImage } from "@/components/common/cdn-image";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";
import { canvasVectorStyleSchema, vectorBoxOutline, vectorBoxStyle } from "./shapes/vector-box";
import { useMediaLoadState } from "./use-media-load-state";

export function styledImageContent(shape: TLImageShape, natural?: { w: number; h: number }) {
  const fit = layerMetadataSchema.shape.imageFit.safeParse(shape.meta.imageFit);
  if (shape.props.crop || !fit.success || fit.data?.fit !== "contain" || !natural?.w || !natural.h)
    return { shape, x: 0, y: 0 };
  const scale = Math.min(shape.props.w / natural.w, shape.props.h / natural.h);
  const w = natural.w * scale;
  const h = natural.h * scale;
  return {
    shape: { ...shape, props: { ...shape.props, w, h } },
    x: (shape.props.w - w) * { left: 0, center: 0.5, right: 1 }[fit.data.positionX],
    y: (shape.props.h - h) * { top: 0, center: 0.5, bottom: 1 }[fit.data.positionY],
  };
}

function imageFrameBorder(
  { w, h }: TLImageShape["props"],
  style: Extract<EditableLayer, { kind: "vector" }>,
) {
  const width = Math.min(style.borderWidth, w, h);
  if (!width) return null;
  const radius = style.borderRadius;
  return (
    <path
      d={roundedRectPath(
        w,
        h,
        style.borderRadiusCorners ?? [radius, radius, radius, radius],
        width / 2,
      )}
      fill="none"
      stroke={style.borderColor}
      strokeLinejoin="miter"
      strokeWidth={width}
    />
  );
}

export class BerryonImageShapeUtil extends ImageShapeUtil {
  static override type = "image" as const;

  override canCrop(shape?: TLImageShape) {
    return Boolean(shape && usesNativeImageEditing(shape.meta));
  }

  private styledContent(shape: TLImageShape) {
    const asset = shape.props.assetId ? this.editor.getAsset(shape.props.assetId) : undefined;
    return styledImageContent(shape, asset?.type === "image" ? asset.props : undefined);
  }

  override async toSvg(shape: TLImageShape, ctx: SvgExportContext) {
    const style = canvasVectorStyleSchema.safeParse(shape.meta.imageStyle);
    if (!style.success) return super.toSvg(shape, ctx);
    const content = this.styledContent(shape);
    const image = await super.toSvg(content.shape, ctx);
    const clipId = `layer-clip-${shape.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    return (
      <g>
        <defs>
          <clipPath id={clipId}>{vectorBoxOutline(shape.props, style.data)}</clipPath>
        </defs>
        <foreignObject width={shape.props.w} height={shape.props.h}>
          <div style={{ ...vectorBoxStyle(style.data), border: "none" }} />
        </foreignObject>
        <g clipPath={`url(#${clipId})`}>
          <g transform={`translate(${content.x} ${content.y})`}>{image}</g>
        </g>
        {imageFrameBorder(shape.props, style.data)}
      </g>
    );
  }

  override component(shape: TLImageShape) {
    if (shape.meta.brandBoardSlot && shape.meta.source === "draft" && !shape.props.assetId) {
      return (
        <HTMLContainer
          style={{
            width: shape.props.w,
            height: shape.props.h,
            backgroundColor: "#ECEBE6",
            border: "1px solid #DAD9D4",
          }}
        />
      );
    }
    const imageStyle = canvasVectorStyleSchema.safeParse(shape.meta.imageStyle);
    if (imageStyle.success) {
      const content = this.styledContent(shape);
      const border = imageFrameBorder(shape.props, imageStyle.data);
      return (
        <HTMLContainer
          className="[&_.tl-image-container]:rounded-none!"
          style={{
            ...vectorBoxStyle(imageStyle.data),
            border: "none",
            width: shape.props.w,
            height: shape.props.h,
            overflow: "hidden",
          }}
        >
          <div style={{ position: "absolute", left: content.x, top: content.y }}>
            {super.component(content.shape)}
          </div>
          {border && (
            <svg
              aria-hidden="true"
              width={shape.props.w}
              height={shape.props.h}
              style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
            >
              {border}
            </svg>
          )}
        </HTMLContainer>
      );
    }
    // Decomposed assets use native crop geometry so image-fit survives editing and export.
    if (usesNativeImageEditing(shape.meta)) return super.component(shape);
    const meta = shape.meta as ImageMeta;
    const name = meta?.name || "";
    const isPlaceholder =
      meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing";

    // Keep native image geometry inside the common interaction surface.
    if (!name && !isPlaceholder) {
      return (
        <CanvasMediaSurface shapeId={shape.id} kind="image">
          {super.component(shape)}
        </CanvasMediaSurface>
      );
    }

    return (
      <HTMLContainer id={shape.id}>
        <CanvasMediaSurface shapeId={shape.id} kind="image">
          <BerryonImageComponent shape={shape} name={name} />
        </CanvasMediaSurface>
      </HTMLContainer>
    );
  }
}

function BerryonImageComponent({ shape, name }: { shape: TLImageShape; name: string }) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const meta = shape.meta as ImageMeta;
  const mediaType = meta?.mediaType ?? "image";

  const { url, showPlaceholder, onLoad, imgRef } = useMediaLoadState({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
    source: meta?.source,
  });

  const handleRename = (newName: string) => {
    if (isReadonly) return;
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, name: newName }),
    });
  };

  return (
    <div style={{ position: "relative", width: shape.props.w, height: shape.props.h }}>
      {/* Label floats above the shape — outside tldraw's bounding box */}
      {!meta.brandBoardSlot && (
        <div style={{ position: "absolute", bottom: "100%", left: 0, width: shape.props.w }}>
          <MediaLabel
            shapeId={shape.id}
            name={name}
            type="image"
            modelId={meta?.modelId}
            modelName={meta?.modelName}
            onRename={isReadonly ? undefined : handleRename}
          />
        </div>
      )}
      {/* Image fills the entire shape area (0,0,w,h) */}
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "0.75rem",
          overflow: "hidden",
          background: "transparent",
          position: "relative",
        }}
      >
        {/* Image is always in DOM for preloading, hidden until loaded */}
        {url && (
          <CdnImage
            ref={imgRef}
            src={url}
            alt=""
            onLoad={onLoad}
            style={{
              width: "100%",
              height: "100%",
              objectFit: shape.props.crop ? "cover" : "contain",
              display: "block",
              opacity: showPlaceholder ? 0 : 1,
              transition: "opacity 0.15s ease-out",
            }}
            draggable={false}
          />
        )}
        {/* Placeholder overlay until image is loaded */}
        {showPlaceholder && (
          <div style={{ position: "absolute", inset: 0 }}>
            <MediaPlaceholder
              mediaType={mediaType}
              status={meta?.source === "draft" ? "draft" : "generating"}
              frameWidth={shape.props.w}
              frameHeight={shape.props.h}
            />
          </div>
        )}
      </div>
    </div>
  );
}

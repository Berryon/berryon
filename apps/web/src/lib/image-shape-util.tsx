/**
 * Custom ImageShapeUtil that extends tldraw's default ImageShapeUtil.
 * Adds a name label above images when meta.name is set.
 * Images without a name render with the default tldraw behavior.
 */

import { type EditableLayer, layerMetadataSchema, roundedRectPath } from "@repo/shared";
import { memo, type ReactNode, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { SvgExportContext, TLImageShape } from "tldraw";
import {
  HTMLContainer,
  ImageShapeUtil,
  useEditor,
  useImageOrVideoAsset,
  useReadonly,
  useValue,
} from "tldraw";
import { CanvasMediaSurface } from "@/components/canvas/canvas-media-surface";
import { usesNativeImageEditing } from "@/components/canvas/media-interaction-policy";
import { MediaLabel } from "@/components/canvas/media-label";
import { ShapeMediaPlaceholder } from "@/components/canvas/shape-media-placeholder";
import { Skeleton } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { buildCdnImageUrl } from "./cdn-transform";
import { readGenerationBinding, sanitizeSerializableMeta } from "./generation-binding";
import {
  buildImageAdjustmentFilterCss,
  buildImageTransformCss,
  isDefaultImageAdjustments,
  parseImageAdjustments,
  readImageFlipState,
} from "./image-adjustments";
import type { ImageMeta } from "./image-assets";
import { PLACEHOLDER_IMAGE } from "./image-assets-helpers";
import { imageDisplayState, usesNativeImageRenderer } from "./image-display-state";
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

/** Non-destructive Adjust + Flip live in `meta`; null when the image is untouched. */
function readImageEffects(meta: TLImageShape["meta"]) {
  const adjustments = parseImageAdjustments(meta.adjustments);
  const { flipX, flipY } = readImageFlipState(meta);
  if (isDefaultImageAdjustments(adjustments) && !flipX && !flipY) return null;
  return {
    filter: buildImageAdjustmentFilterCss(adjustments),
    transform: buildImageTransformCss({ flipX, flipY }),
  };
}

function withImageEffects(shape: TLImageShape, children: ReactNode): React.JSX.Element {
  const effects = readImageEffects(shape.meta);
  if (!effects) return <>{children}</>;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: shape.props.w,
        height: shape.props.h,
        filter: effects.filter,
        transform: effects.transform,
      }}
    >
      {children}
    </div>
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
            {withImageEffects(shape, super.component(content.shape))}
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
    if (usesNativeImageEditing(shape.meta)) return withImageEffects(shape, super.component(shape));
    const meta = shape.meta as ImageMeta;
    const name = meta?.name || "";

    // Keep native image geometry inside the common interaction surface.
    if (usesNativeImageRenderer(name, meta.source, readGenerationBinding(meta)?.status)) {
      return (
        <CanvasMediaSurface shapeId={shape.id} kind="image">
          {withImageEffects(shape, super.component(shape))}
        </CanvasMediaSurface>
      );
    }

    return (
      <HTMLContainer id={shape.id}>
        <CanvasMediaSurface shapeId={shape.id} kind="image">
          <BerryonImageComponent key={shape.props.assetId ?? shape.id} shape={shape} name={name} />
        </CanvasMediaSurface>
      </HTMLContainer>
    );
  }
}

function isAnimatedGifUrl(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".gif");
  } catch {
    return url.toLowerCase().endsWith(".gif");
  }
}

const BerryonImageComponent = memo(function BerryonImageComponent({
  shape,
  name,
}: {
  shape: TLImageShape;
  name: string;
}) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const meta = shape.meta as ImageMeta;
  const { url } = useImageOrVideoAsset({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
  });

  const imageUrl = url === PLACEHOLDER_IMAGE ? null : url;
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : undefined;
  // Draft/generating cards hold a 1×1 placeholder asset; they have no pixel size to show yet.
  const isPlaceholder = asset?.type === "image" && asset.props.src === PLACEHOLDER_IMAGE;
  const naturalWidth = isPlaceholder
    ? 0
    : (asset?.type === "image" ? asset.props.w : 0) || meta?.originalWidth || shape.props.w;
  const naturalHeight = isPlaceholder
    ? 0
    : (asset?.type === "image" ? asset.props.h : 0) || meta?.originalHeight || shape.props.h;
  const effects = readImageEffects(shape.meta);

  const handleRename = useCallback(
    (newName: string) => {
      if (isReadonly) return;
      editor.updateShape({
        id: shape.id,
        type: shape.type,
        meta: sanitizeSerializableMeta({ ...shape.meta, name: newName }),
      });
    },
    [editor, isReadonly, shape.id, shape.meta, shape.type],
  );

  return (
    <div style={{ position: "relative", width: shape.props.w, height: shape.props.h }}>
      {/* Label floats above the shape — outside tldraw's bounding box */}
      <div style={{ position: "absolute", bottom: "100%", left: 0, width: shape.props.w }}>
        <MediaLabel
          shapeId={shape.id}
          name={name}
          type={isPlaceholder && meta?.mediaType === "video" ? "video" : "image"}
          modelId={meta?.modelId}
          modelName={meta?.modelName}
          naturalWidth={Math.round(naturalWidth)}
          naturalHeight={Math.round(naturalHeight)}
          onRename={isReadonly ? undefined : handleRename}
        />
      </div>
      <div
        style={{
          width: "100%",
          height: "100%",
          filter: effects?.filter,
          transform: effects?.transform,
        }}
      >
        <CanvasImageBytes key={imageUrl} shape={shape} url={imageUrl} />
      </div>
    </div>
  );
});

const CanvasImageBytes = memo(function CanvasImageBytes({
  shape,
  url,
}: {
  shape: TLImageShape;
  url: string | null;
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { imgRef, attempt, state, retryLoad } = useMediaLoadState();
  const meta = shape.meta as ImageMeta;
  const status = imageDisplayState(meta.source, readGenerationBinding(meta)?.status, state);

  // Coarse 3-tier LOD bucket (0 = 640px, 1 = 1280px, 2 = full original) with monotonic upgrade
  // so zoomed-out boards avoid decoding multi-MB 4K originals while zooming in upgrades seamlessly.
  const lodTier = useValue("image lod tier", () => {
    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const screenPx = Math.max(shape.props.w, shape.props.h) * editor.getZoomLevel() * dpr;
    if (screenPx <= 520) return 0;
    if (screenPx <= 1100) return 1;
    return 2;
  }, [editor, shape.props.h, shape.props.w]);
  const highestTierRef = useRef(lodTier);
  if (lodTier > highestTierRef.current) {
    highestTierRef.current = lodTier;
  }
  const effectiveTier = highestTierRef.current;

  let displayUrl = url;
  if (url && !shape.props.crop && !isAnimatedGifUrl(url)) {
    if (effectiveTier === 0) {
      displayUrl = buildCdnImageUrl(url, { preset: "previewCard" });
    } else if (effectiveTier === 1) {
      displayUrl = buildCdnImageUrl(url, { preset: "preview" });
    }
  }

  if (meta.deliverableId && !meta.imageId) {
    return (
      <ShapeMediaPlaceholder
        meta={meta}
        mediaType="image"
        frameWidth={shape.props.w}
        frameHeight={shape.props.h}
      />
    );
  }
  return (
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
      {displayUrl && (
        <CdnImage
          key={attempt}
          ref={imgRef}
          src={displayUrl}
          alt=""
          decoding="async"
          style={{
            width: "100%",
            height: "100%",
            objectFit: shape.props.crop ? "cover" : "contain",
            display: "block",
            opacity: status === "ready" ? 1 : 0,
            transition: "opacity 0.15s ease-out",
          }}
          draggable={false}
        />
      )}
      {/* Placeholder overlay until image is loaded */}
      {(status === "draft" || status === "generating") && (
        <div style={{ position: "absolute", inset: 0 }}>
          <ShapeMediaPlaceholder
            mediaType={meta.mediaType ?? "image"}
            meta={meta}
            frameWidth={shape.props.w}
            frameHeight={shape.props.h}
          />
        </div>
      )}
      {status === "loading" && (
        <div role="status" aria-busy="true" className="absolute inset-0">
          <Skeleton className="h-full w-full" />
          <span className="sr-only">{t("imagePreview.loading")}</span>
        </div>
      )}
      {(status === "error" || status === "failed" || status === "cancelled") && (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted p-2 text-center text-xs text-muted-foreground"
        >
          {status === "error" && (
            <>
              {t("imagePreview.loadFailed")}
              <Button
                size="sm"
                variant="outline"
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  retryLoad();
                }}
              >
                {t("imagePreview.retry")}
              </Button>
            </>
          )}
          {status === "failed" && t("rail.taskStatuses.failed")}
          {status === "cancelled" && t("rail.taskStatuses.cancelled")}
        </div>
      )}
    </div>
  );
});

/**
 * Custom ImageShapeUtil that extends tldraw's default ImageShapeUtil.
 * Adds a name label above images when meta.name is set.
 * Images without a name render with the default tldraw behavior.
 */

import { MediaLabel } from "@/components/canvas/media-label";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { CdnImage } from "@/components/common/cdn-image";
import type { TLImageShape } from "tldraw";
import { HTMLContainer, ImageShapeUtil, useEditor } from "tldraw";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";
import { useMediaLoadState } from "./use-media-load-state";

export class BerryonImageShapeUtil extends ImageShapeUtil {
  static override type = "image" as const;

  override component(shape: TLImageShape) {
    const meta = shape.meta as ImageMeta;
    const name = meta?.name || "";
    const isPlaceholder =
      meta?.source === "draft" || meta?.source === "generating" || meta?.source === "decomposing";

    // No custom label / placeholder -> use default tldraw rendering.
    if (!name && !isPlaceholder) {
      return super.component(shape);
    }

    return (
      <HTMLContainer id={shape.id}>
        <BerryonImageComponent shape={shape} name={name} />
      </HTMLContainer>
    );
  }
}

function BerryonImageComponent({ shape, name }: { shape: TLImageShape; name: string }) {
  const editor = useEditor();
  const meta = shape.meta as ImageMeta;
  const mediaType = meta?.mediaType ?? "image";

  const { url, showPlaceholder, onLoad, imgRef } = useMediaLoadState({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
    source: meta?.source,
  });

  const handleRename = (newName: string) => {
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, name: newName }),
    });
  };

  return (
    <div style={{ position: "relative", width: shape.props.w, height: shape.props.h }}>
      {/* Label floats above the shape — outside tldraw's bounding box */}
      <div style={{ position: "absolute", bottom: "100%", left: 0, width: shape.props.w }}>
        <MediaLabel
          shapeId={shape.id}
          name={name}
          type="image"
          modelId={meta?.modelId}
          modelName={meta?.modelName}
          onRename={handleRename}
        />
      </div>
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
              objectFit: "cover",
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

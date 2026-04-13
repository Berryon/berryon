/**
 * Custom ImageShapeUtil that extends tldraw's default ImageShapeUtil.
 * Adds a name label above images when meta.name is set.
 * Images without a name render with the default tldraw behavior.
 */

import { MediaLabel } from "@/components/canvas/media-label";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { CdnImage } from "@/components/common/cdn-image";
import type { TLImageShape } from "tldraw";
import { HTMLContainer, ImageShapeUtil, useEditor, useImageOrVideoAsset } from "tldraw";
import type { ImageMeta } from "./image-assets";

export class BerryonImageShapeUtil extends ImageShapeUtil {
  static override type = "image" as const;

  override component(shape: TLImageShape) {
    const meta = shape.meta as ImageMeta;
    const name = meta?.name || "";
    const isPlaceholder = meta?.source === "draft" || meta?.source === "generating";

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
  const isPlaceholder = meta?.source === "draft" || meta?.source === "generating";
  const mediaType = meta?.mediaType ?? "image";

  // Resolve asset URL via tldraw's hook so we also get the temporary blob preview
  // while the upload is still in flight (asset.props.src is not set yet).
  const { url } = useImageOrVideoAsset({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
  });
  const src = url ?? "";
  // Placeholder is a 1x1 transparent PNG — don't render it as an image
  const hasRealImage = !!src && !isPlaceholder;

  const handleRename = (newName: string) => {
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: { ...shape.meta, name: newName },
    });
  };

  return (
    <div style={{ position: "relative", width: shape.props.w, height: shape.props.h }}>
      {/* Label floats above the shape — outside tldraw's bounding box */}
      <div style={{ position: "absolute", bottom: "100%", left: 0, width: shape.props.w }}>
        <MediaLabel shapeId={shape.id} name={name} type="image" onRename={handleRename} />
      </div>
      {/* Image fills the entire shape area (0,0,w,h) */}
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "0.75rem",
          overflow: "hidden",
          background: "#1a1a1a",
        }}
      >
        {hasRealImage ? (
          <CdnImage
            src={src}
            alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            draggable={false}
          />
        ) : (
          <MediaPlaceholder
            mediaType={mediaType}
            status={meta?.source === "draft" ? "draft" : "generating"}
            width={shape.props.w}
            height={shape.props.h}
          />
        )}
      </div>
    </div>
  );
}

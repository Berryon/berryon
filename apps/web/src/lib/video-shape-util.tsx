import type { TLVideoShape } from "tldraw";
import { HTMLContainer, useEditor, useReadonly, VideoShapeUtil } from "tldraw";
import { MediaLabel } from "@/components/canvas/media-label";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { BerryonVideoComponent } from "@/components/canvas/video-shape-component";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";
import { useMediaLoadState } from "./use-media-load-state";

/**
 * Custom VideoShapeUtil that replaces tldraw's default VideoShapeUtil.
 * Keeps type="video" so tldraw snapshot serialization works as-is.
 * Overrides component() to render inline playback with custom UI.
 *
 * Interaction model:
 * - Single click: select shape (shows FloatingToolbar)
 * - Double click: enter editing mode = start video playback
 * - Click elsewhere / Escape: exit editing = stop playback
 */
export class BerryonVideoShapeUtil extends VideoShapeUtil {
  static override type = "video" as const;

  override component(shape: TLVideoShape) {
    return (
      <HTMLContainer id={shape.id}>
        <BerryonVideoWithLabel shape={shape} />
      </HTMLContainer>
    );
  }
}

function BerryonVideoWithLabel({ shape }: { shape: TLVideoShape }) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const meta = shape.meta as ImageMeta;
  const name = meta?.name || "";

  const handleRename = (newName: string) => {
    if (isReadonly) return;
    editor.updateShape({
      id: shape.id,
      type: shape.type,
      meta: sanitizeSerializableMeta({ ...shape.meta, name: newName }),
    });
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {name && (
        <div style={{ position: "absolute", bottom: "100%", left: 0, width: "100%" }}>
          <MediaLabel
            shapeId={shape.id}
            name={name}
            type="video"
            modelId={meta?.modelId}
            modelName={meta?.modelName}
            onRename={isReadonly ? undefined : handleRename}
          />
        </div>
      )}
      {isReadonly ? <ReadonlyVideo shape={shape} /> : <BerryonVideoComponent shape={shape} />}
    </div>
  );
}

function ReadonlyVideo({ shape }: { shape: TLVideoShape }) {
  const meta = shape.meta as ImageMeta | undefined;
  const { url, showPlaceholder, onLoad } = useMediaLoadState({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
    source: meta?.source,
  });

  return (
    <div
      style={{
        position: "relative",
        width: shape.props.w,
        height: shape.props.h,
        overflow: "hidden",
        borderRadius: "0.75rem",
        background: "#000",
        pointerEvents: "all",
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {url && (
        // biome-ignore lint/a11y/useMediaCaption: AI-generated videos have no captions
        <video
          src={url}
          controls
          loop
          preload="metadata"
          onLoadedData={onLoad}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
            opacity: showPlaceholder ? 0 : 1,
          }}
        />
      )}
      {showPlaceholder && (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <MediaPlaceholder
            mediaType="video"
            status={meta?.source === "draft" ? "draft" : "generating"}
            frameWidth={shape.props.w}
            frameHeight={shape.props.h}
          />
        </div>
      )}
    </div>
  );
}

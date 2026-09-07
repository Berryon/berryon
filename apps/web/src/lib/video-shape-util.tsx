import type { TLVideoShape } from "tldraw";
import { HTMLContainer, useEditor, VideoShapeUtil } from "tldraw";
import { MediaLabel } from "@/components/canvas/media-label";
import { BerryonVideoComponent } from "@/components/canvas/video-shape-component";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";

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
  const meta = shape.meta as ImageMeta;
  const name = meta?.name || "";

  const handleRename = (newName: string) => {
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
            onRename={handleRename}
          />
        </div>
      )}
      <BerryonVideoComponent shape={shape} />
    </div>
  );
}

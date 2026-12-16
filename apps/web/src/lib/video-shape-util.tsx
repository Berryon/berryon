import type { TLVideoShape } from "tldraw";
import { HTMLContainer, useEditor, useReadonly, VideoShapeUtil } from "tldraw";
import { MediaLabel } from "@/components/canvas/media-label";
import { BerryonVideoComponent } from "@/components/canvas/video-shape-component";
import { sanitizeSerializableMeta } from "./generation-binding";
import type { ImageMeta } from "./image-assets";

/**
 * Keeps tldraw's `video` type for snapshot serialization. Play/pause, seek, time, mute and
 * fullscreen controls stay in the shape. Double-click or toolbar Preview opens the large preview.
 */
export class BerryonVideoShapeUtil extends VideoShapeUtil {
  static override type = "video" as const;

  // Playback is driven by the custom inline player, so double-click should
  // open the preview instead of tldraw's native video editing mode.
  override canEdit() {
    return false;
  }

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
      <BerryonVideoComponent shape={shape} />
    </div>
  );
}

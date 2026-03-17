import { MediaLabel } from "@/components/canvas/media-label";
import { BerryonVideoComponent } from "@/components/canvas/video-shape-component";
import type { TLVideoShape } from "tldraw";
import { HTMLContainer, VideoShapeUtil } from "tldraw";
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
    const meta = shape.meta as ImageMeta;
    const name = meta?.name || "";

    return (
      <HTMLContainer id={shape.id}>
        <div style={{ position: "relative", width: "100%", height: "100%" }}>
          {name && (
            <div style={{ position: "absolute", bottom: "100%", left: 0, width: "100%" }}>
              <MediaLabel name={name} type="video" />
            </div>
          )}
          <BerryonVideoComponent shape={shape} />
        </div>
      </HTMLContainer>
    );
  }
}

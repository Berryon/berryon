import { BerryonVideoComponent } from "@/components/canvas/video-shape-component";
import type { TLVideoShape } from "tldraw";
import { HTMLContainer, VideoShapeUtil } from "tldraw";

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
        <BerryonVideoComponent shape={shape} />
      </HTMLContainer>
    );
  }
}

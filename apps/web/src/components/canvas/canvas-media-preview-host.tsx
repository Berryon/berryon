import { useEffect } from "react";
import { useEditor, useValue } from "tldraw";
import { useCanvasMediaPreview } from "./canvas-media-preview";
import { sameCanvasMedia } from "./canvas-media-session";
import { getCanvasMediaTarget } from "./canvas-media-target";
import { ImagePreviewDialog } from "./image-preview-dialog";
import { useCanvasMediaGestures } from "./use-canvas-media-gestures";
import { VideoPreviewDialog } from "./video-preview-dialog";

export function CanvasMediaPreviewHost() {
  const editor = useEditor();
  useCanvasMediaGestures();
  const media = useCanvasMediaPreview();
  const preview = media?.preview;
  const valid = useValue("preview media identity", () => {
    if (!preview) return false;
    const target = getCanvasMediaTarget(editor, preview.target.shapeId);
    return !!target && sameCanvasMedia(target, preview.target);
  }, [editor, preview]);
  const session = media?.session;
  const closePreview = media?.closePreview;
  useEffect(
    () =>
      editor.store.listen(
        ({ changes }) => {
          for (const record of Object.values(changes.removed)) {
            if (record.typeName === "shape") session?.forget(record.id);
          }
          for (const [before, after] of Object.values(changes.updated)) {
            if (
              before.typeName === "shape" &&
              after.typeName === "shape" &&
              (before.type === "video" || before.type === "image") &&
              "assetId" in before.props &&
              (after.type !== before.type ||
                !("assetId" in after.props) ||
                before.props.assetId !== after.props.assetId)
            ) {
              session?.forget(before.id);
            }
          }
        },
        { scope: "document" },
      ),
    [editor, session],
  );
  useEffect(() => {
    if (preview && !valid) {
      if (!getCanvasMediaTarget(editor, preview.target.shapeId))
        session?.forget(preview.target.shapeId);
      closePreview?.();
    }
  }, [editor, preview, valid, session, closePreview]);
  if (!preview || !valid || !closePreview) return null;
  if (preview.target.kind === "image") {
    return (
      <ImagePreviewDialog
        key={preview.id}
        src={preview.target.src}
        alt={preview.target.label}
        onClose={closePreview}
        returnFocusTo={preview.opener}
      />
    );
  }
  return (
    <VideoPreviewDialog
      key={preview.id}
      src={preview.target.src}
      label={preview.target.label}
      poster={preview.target.poster}
      durationHint={preview.target.durationHint}
      initialPlayback={preview.initialPlayback}
      onPlaybackChange={(snapshot) => {
        preview.playback.current = snapshot;
      }}
      returnFocusTo={preview.opener}
      onClose={closePreview}
    />
  );
}

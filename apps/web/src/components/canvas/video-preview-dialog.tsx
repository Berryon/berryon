import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import type { CanvasPlaybackSnapshot, CanvasPlayerHandle } from "./canvas-media-session";
import { CanvasVideoPlayer } from "./canvas-video-player";
import { MediaPreviewShell } from "./media-preview-shell";

interface VideoPreviewDialogProps {
  src: string;
  poster?: string | null;
  label: string;
  durationHint?: number;
  initialPlayback?: CanvasPlaybackSnapshot;
  onPlaybackChange?: (snapshot: CanvasPlaybackSnapshot) => void;
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
}
export function VideoPreviewDialog({
  src,
  poster,
  label,
  durationHint,
  initialPlayback,
  onPlaybackChange,
  returnFocusTo,
  onClose,
}: VideoPreviewDialogProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const focusRef = useRef<HTMLElement | null>(null);
  const playerRef = useRef<CanvasPlayerHandle | null>(null);
  useLayoutEffect(() => () => playerRef.current?.pause(), []);
  const close = () => {
    const player = playerRef.current;
    if (player) {
      onPlaybackChange?.(player.read());
      player.pause();
    }
    onClose();
  };
  return (
    <MediaPreviewShell
      editor={editor}
      label={label || t("videoPreview.video")}
      src={src}
      onClose={close}
      returnFocusTo={returnFocusTo}
      focusRef={focusRef}
    >
      <div className="flex min-h-0 flex-1 items-center justify-center bg-black p-3 sm:p-6">
        <CanvasVideoPlayer
          variant="preview"
          focusRef={focusRef}
          playerRef={playerRef}
          src={src}
          poster={poster}
          label={label || t("videoPreview.video")}
          durationHint={durationHint}
          initialPlayback={initialPlayback}
          onPlaybackChange={onPlaybackChange}
        />
      </div>
    </MediaPreviewShell>
  );
}

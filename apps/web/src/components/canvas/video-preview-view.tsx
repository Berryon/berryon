import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { CanvasPlaybackSnapshot, CanvasPlayerHandle } from "./canvas-media-session";
import { CanvasVideoPlayer } from "./canvas-video-player";
import { MediaPreviewShell, type PreviewEditor } from "./media-preview-shell";

export interface VideoPreviewViewProps {
  src: string;
  poster?: string | null;
  label: string;
  durationHint?: number;
  initialPlayback?: CanvasPlaybackSnapshot;
  onPlaybackChange?: (snapshot: CanvasPlaybackSnapshot) => void;
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
  /** Present on the tldraw canvas; omit for hosts outside it (the node canvas). */
  editor?: PreviewEditor;
  /** Extra header actions rendered before the download button. */
  actions?: ReactNode;
  downloadable?: boolean;
}
/** tldraw-free fullscreen video viewer; `VideoPreviewDialog` is its design-canvas wrapper. */
export function VideoPreviewView({
  src,
  poster,
  label,
  durationHint,
  initialPlayback,
  onPlaybackChange,
  returnFocusTo,
  onClose,
  editor,
  actions,
  downloadable,
}: VideoPreviewViewProps) {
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
      downloadable={downloadable}
      label={label || t("videoPreview.video")}
      src={src}
      onClose={close}
      returnFocusTo={returnFocusTo}
      focusRef={focusRef}
      toolbar={actions}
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

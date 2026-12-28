import { type Ref, type SyntheticEvent, useState } from "react";
import type { CanvasPlayerHandle } from "@/components/canvas/canvas-media-session";
import { CanvasVideoPlayer } from "@/components/canvas/canvas-video-player";

export function ToolVideoPreview({
  src,
  label,
  width,
  height,
  durationHint,
  playerRef,
  onDuration,
}: {
  src: string;
  label: string;
  width?: number;
  height?: number;
  durationHint?: number;
  playerRef?: Ref<CanvasPlayerHandle>;
  onDuration?: (seconds: number) => void;
}) {
  const [measured, setMeasured] = useState<number | null>(null);
  const ratio = measured ?? (width && height ? width / height : 16 / 9);
  const readMetadata = (event: SyntheticEvent) => {
    if (!(event.target instanceof HTMLVideoElement)) return;
    const { videoWidth, videoHeight, duration } = event.target;
    if (videoWidth && videoHeight) setMeasured(videoWidth / videoHeight);
    onDuration?.(duration);
  };
  return (
    <div
      data-tool-video
      onLoadedMetadataCapture={readMetadata}
      className="[--preview-height:min(56dvh,520px)] max-sm:[--preview-height:26dvh]"
      style={{ aspectRatio: ratio, width: `min(100%, calc(var(--preview-height) * ${ratio}))` }}
    >
      <CanvasVideoPlayer
        src={src}
        label={label}
        durationHint={durationHint}
        selected
        playerRef={playerRef}
      />
    </div>
  );
}

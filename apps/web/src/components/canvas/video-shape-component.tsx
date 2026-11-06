import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TLVideoShape } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import { useMediaLoadState } from "@/lib/use-media-load-state";
import { CanvasVideoPlayer } from "./canvas-video-player";
import { MediaPlaceholder } from "./media-placeholder";
import { VideoPreviewDialog } from "./video-preview-dialog";

interface BerryonVideoComponentProps {
  shape: TLVideoShape;
}

/**
 * Canvas video shape: poster + inline player with seek/mute/fullscreen controls.
 *
 * - Click the center play button to start inline playback (no double-click edit mode).
 * - Controls stay out of the way until hover/play; double-click opens the large preview.
 * - The preview dialog uses the same player and stops playback of other canvas videos.
 */
export function BerryonVideoComponent({ shape }: BerryonVideoComponentProps) {
  const { t } = useTranslation("canvas");
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const meta = shape.meta as ImageMeta | undefined;

  const { url, showPlaceholder, onLoad } = useMediaLoadState({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
    source: meta?.source,
  });

  // Extract the first frame as a poster so the paused card is not a black box.
  useEffect(() => {
    if (!url) {
      setPosterUrl(null);
      return;
    }

    let cancelled = false;
    let settled = false;
    let removed = false;
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "metadata";

    const settle = () => {
      if (cancelled || settled) return;
      settled = true;
      onLoad();
    };
    const removeVideo = () => {
      if (removed) return;
      removed = true;
      video.removeEventListener("loadeddata", handleLoadedData);
      video.removeEventListener("seeked", handleSeeked);
      video.removeEventListener("error", handleError);
      video.remove();
    };
    const handleSeeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const context = canvas.getContext("2d");
        if (context && !cancelled) {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          setPosterUrl(canvas.toDataURL("image/jpeg", 0.8));
        }
      } catch {
        // CORS or decode failure: fall back to the <video> element's own first frame.
      }
      settle();
      removeVideo();
    };
    const handleLoadedData = () => {
      video.currentTime = 0.1;
    };
    const handleError = () => {
      settle();
      removeVideo();
    };

    video.addEventListener("loadeddata", handleLoadedData);
    video.addEventListener("seeked", handleSeeked);
    video.addEventListener("error", handleError);
    video.src = url;

    return () => {
      cancelled = true;
      removeVideo();
    };
  }, [url, onLoad]);

  const placeholder = showPlaceholder || !url;
  if (placeholder) {
    return (
      <div className="h-full w-full overflow-hidden rounded-xl">
        <MediaPlaceholder
          mediaType="video"
          status={meta?.source === "draft" ? "draft" : "generating"}
          frameWidth={shape.props.w}
          frameHeight={shape.props.h}
        />
      </div>
    );
  }

  const label = meta?.name || t("videoPreview.video");
  const duration = meta?.duration;

  return (
    <>
      <CanvasVideoPlayer
        src={url}
        poster={posterUrl}
        label={label}
        durationHint={duration}
        compact={shape.props.w < 260}
        onOpenFullscreen={() => setPreviewOpen(true)}
        onDoubleClick={() => setPreviewOpen(true)}
      />
      {previewOpen ? (
        <VideoPreviewDialog
          src={url}
          poster={posterUrl}
          label={label}
          durationHint={duration}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </>
  );
}

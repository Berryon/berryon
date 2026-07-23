import type { ImageMeta } from "@/lib/image-assets";
import { useMediaLoadState } from "@/lib/use-media-load-state";
import { PlayIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { type TLVideoShape, useIsEditing } from "tldraw";
import { MediaPlaceholder } from "./media-placeholder";

interface BerryonVideoComponentProps {
  shape: TLVideoShape;
}

/**
 * Custom video shape component for inline playback on the canvas.
 *
 * Uses tldraw's native editing state to control playback:
 * - Default: shows first frame poster + play button overlay
 * - Editing (double-click): shows <video> with native controls, auto-plays
 * - Exit editing (click elsewhere / Escape): stops playback, returns to poster
 */
export function BerryonVideoComponent({ shape }: BerryonVideoComponentProps) {
  const isEditing = useIsEditing(shape.id);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const meta = shape.meta as ImageMeta | undefined;

  const { url, showPlaceholder, onLoad } = useMediaLoadState({
    shapeId: shape.id,
    assetId: shape.props.assetId ?? null,
    width: shape.props.w,
    source: meta?.source,
  });

  // Extract first frame as poster image
  useEffect(() => {
    if (!url) {
      setPosterUrl(null);
      return;
    }

    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "metadata";

    const handleSeeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          setPosterUrl(canvas.toDataURL("image/jpeg", 0.8));
          // Signal that media is "loaded" once we have the poster
          onLoad();
        }
      } catch {
        // CORS or other error — use fallback
      }
      video.remove();
    };

    const handleLoadedData = () => {
      video.currentTime = 0.1; // Seek slightly past 0 for more reliable frame capture
    };

    video.addEventListener("loadeddata", handleLoadedData);
    video.addEventListener("seeked", handleSeeked);
    video.addEventListener("error", () => video.remove());

    video.src = url;

    return () => {
      video.removeEventListener("loadeddata", handleLoadedData);
      video.removeEventListener("seeked", handleSeeked);
      video.remove();
    };
  }, [url, onLoad]);

  // Pause the actual video element when exiting editing mode
  useEffect(() => {
    if (!isEditing && videoRef.current) {
      videoRef.current.pause();
    }
  }, [isEditing]);

  // Show placeholder when generating or URL not ready or poster not extracted
  const showVideoPlaceholder = showPlaceholder || (!isEditing && !posterUrl);

  if (showVideoPlaceholder) {
    return (
      <div
        style={{
          width: shape.props.w,
          height: shape.props.h,
          borderRadius: "0.75rem",
          overflow: "hidden",
        }}
      >
        <MediaPlaceholder
          mediaType="video"
          status={meta?.source === "draft" ? "draft" : "generating"}
          frameWidth={shape.props.w}
          frameHeight={shape.props.h}
        />
      </div>
    );
  }

  // Editing mode = playback
  if (isEditing) {
    return (
      <div
        style={{
          width: shape.props.w,
          height: shape.props.h,
          pointerEvents: "all",
          position: "relative",
          borderRadius: "0.75rem",
          overflow: "hidden",
        }}
      >
        {/* biome-ignore lint/a11y/useMediaCaption: AI-generated videos have no captions */}
        <video
          ref={videoRef}
          src={url ?? undefined}
          controls
          autoPlay
          loop
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            background: "#000",
            display: "block",
          }}
        />
      </div>
    );
  }

  // Poster state: show first frame + play button overlay
  return (
    <div
      style={{
        width: shape.props.w,
        height: shape.props.h,
        position: "relative",
        pointerEvents: "all",
        background: "#000",
        overflow: "hidden",
        borderRadius: "0.75rem",
      }}
    >
      {/* Poster image */}
      <img
        src={posterUrl ?? undefined}
        alt=""
        draggable={false}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          display: "block",
        }}
      />

      {/* PlayIcon button overlay — visual hint only, double-click enters editing/playback */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: Math.max(40, Math.min(shape.props.w, shape.props.h) * 0.2),
          height: Math.max(40, Math.min(shape.props.w, shape.props.h) * 0.2),
          borderRadius: "50%",
          background: "rgba(0, 0, 0, 0.55)",
          border: "2px solid rgba(255, 255, 255, 0.8)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <PlayIcon
          fill="white"
          stroke="white"
          style={{
            width: "50%",
            height: "50%",
          }}
        />
      </div>
    </div>
  );
}

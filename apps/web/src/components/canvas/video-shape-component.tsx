import type { ImageMeta } from "@/lib/image-assets";
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type TLVideoShape, useImageOrVideoAsset, useIsEditing } from "tldraw";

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

  const { url } = useImageOrVideoAsset({
    shapeId: shape.id,
    assetId: shape.props.assetId,
    width: shape.props.w,
  });

  // Extract first frame as poster image
  useEffect(() => {
    if (!url) return;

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
  }, [url]);

  // Pause the actual video element when exiting editing mode
  useEffect(() => {
    if (!isEditing && videoRef.current) {
      videoRef.current.pause();
    }
  }, [isEditing]);

  const meta = shape.meta as ImageMeta | undefined;
  const isGenerating = meta?.source === "generating";

  // Don't render video UI for generating placeholders
  if (isGenerating || !url) {
    return (
      <div
        style={{
          width: shape.props.w,
          height: shape.props.h,
          background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "all",
        }}
      />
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
        }}
      >
        {/* biome-ignore lint/a11y/useMediaCaption: AI-generated videos have no captions */}
        <video
          ref={videoRef}
          src={url}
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
      }}
    >
      {/* Poster image or fallback gradient */}
      {posterUrl ? (
        <img
          src={posterUrl}
          alt=""
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
          }}
        />
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
          }}
        />
      )}

      {/* Play button overlay — visual hint only, double-click enters editing/playback */}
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
        <Play
          fill="white"
          stroke="white"
          style={{
            width: "50%",
            height: "50%",
            marginLeft: "8%", // Optical center for play icon
          }}
        />
      </div>

      {/* VIDEO label */}
      <div
        style={{
          position: "absolute",
          bottom: 6,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: Math.max(10, Math.min(shape.props.w, shape.props.h) * 0.05),
          color: "rgba(255, 255, 255, 0.6)",
          fontWeight: 600,
          letterSpacing: "0.05em",
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        VIDEO
      </div>
    </div>
  );
}

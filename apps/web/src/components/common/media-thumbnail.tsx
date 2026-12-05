import { FilmStripIcon, ImageIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  buildCdnImageUrl,
  buildCdnVideoPosterUrl,
  type CdnImageTransformPresetName,
  type CdnVideoPosterPresetName,
  isSupportedVideoUrl,
  isTransformableCdnUrl,
} from "@/lib/cdn-transform";
import { videoFirstFrameUrl } from "@/lib/video-thumbnail";
import { CdnImage, type CdnImageProps } from "./cdn-image";

type FrameState = "cover" | "poster" | "video" | "failed";

export interface MediaThumbnailProps {
  src: string | null | undefined;
  mediaType?: "image" | "video" | string | null;
  /** Persisted still image for a video (or the same URL as `src` for an image). */
  coverSrc?: string | null;
  imagePreset: CdnImageTransformPresetName;
  videoPreset?: CdnVideoPosterPresetName;
  alt?: string;
  className?: string;
  loading?: CdnImageProps["loading"];
  decoding?: CdnImageProps["decoding"];
  /** Render a type icon when every frame fails. Defaults to true. */
  showFallbackIcon?: boolean;
  /** Allow the `<video>` first-frame fallback. Defaults to true. */
  allowVideoFallback?: boolean;
}

function isVideoSource(src: string, mediaType: MediaThumbnailProps["mediaType"]): boolean {
  if (mediaType === "video") return true;
  if (mediaType === "image") return false;
  return isSupportedVideoUrl(src);
}

function initialState(props: {
  src: string | null | undefined;
  coverSrc: string | null | undefined;
  video: boolean;
  allowVideoFallback: boolean;
  videoPreset: CdnVideoPosterPresetName;
}): FrameState {
  if (!props.src) return "failed";
  if (props.coverSrc) return "cover";
  if (!props.video) return "poster";
  const poster = buildCdnVideoPosterUrl(props.src, { preset: props.videoPreset });
  if (poster !== props.src) return "poster";
  return props.allowVideoFallback ? "video" : "failed";
}

/**
 * One media thumbnail for every list, card, feed and preview surface.
 *
 * Order: persisted cover image -> Cloudflare video poster -> `<video>` first frame -> type icon.
 * Surfaces pass `mediaType` from the API; extension sniffing is only a fallback so extensionless
 * Workflow keys still render through the `<video>` path.
 */
export function MediaThumbnail(props: MediaThumbnailProps) {
  const {
    src,
    mediaType,
    coverSrc,
    imagePreset,
    videoPreset = "assetCard",
    alt = "",
    className,
    loading = "lazy",
    decoding = "async",
    showFallbackIcon = true,
    allowVideoFallback = true,
  } = props;
  const video = src ? isVideoSource(src, mediaType) : false;
  const mediaKey = `${src ?? ""}|${coverSrc ?? ""}|${video ? "video" : "image"}`;
  const [state, setState] = useState<{ key: string; frame: FrameState }>(() => ({
    key: mediaKey,
    frame: initialState({ src, coverSrc, video, allowVideoFallback, videoPreset }),
  }));
  const frame =
    state.key === mediaKey
      ? state.frame
      : initialState({ src, coverSrc, video, allowVideoFallback, videoPreset });
  const advance = (next: FrameState) => setState({ key: mediaKey, frame: next });

  if (!src) return null;

  if (video && frame === "video") {
    if (!allowVideoFallback) return null;
    return (
      <video
        className={className}
        src={videoFirstFrameUrl(src)}
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        tabIndex={-1}
        onError={() => advance("failed")}
      />
    );
  }

  if (video && frame === "cover" && coverSrc) {
    return (
      <CdnImage
        src={buildCdnImageUrl(coverSrc, { preset: imagePreset })}
        alt={alt}
        className={className}
        loading={loading}
        decoding={decoding}
        onError={() => advance("poster")}
      />
    );
  }

  if (video && frame === "poster") {
    const poster = buildCdnVideoPosterUrl(src, { preset: videoPreset });
    if (poster !== src && isTransformableCdnUrl(src)) {
      return (
        <CdnImage
          src={poster}
          alt={alt}
          className={className}
          loading={loading}
          decoding={decoding}
          onError={() => advance(allowVideoFallback ? "video" : "failed")}
        />
      );
    }
    if (allowVideoFallback)
      return (
        <MediaThumbnailVideo src={src} className={className} onError={() => advance("failed")} />
      );
    return <MediaThumbnailIcon video={true} className={className} />;
  }

  if (!video && frame !== "failed") {
    return (
      <CdnImage
        src={buildCdnImageUrl(coverSrc ?? src, { preset: imagePreset })}
        alt={alt}
        className={className}
        loading={loading}
        decoding={decoding}
        onError={() => advance("failed")}
      />
    );
  }

  if (!showFallbackIcon) return null;
  return <MediaThumbnailIcon video={video} className={className} />;
}

function MediaThumbnailVideo(props: { src: string; className?: string; onError: () => void }) {
  return (
    <video
      className={props.className}
      src={videoFirstFrameUrl(props.src)}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onError={props.onError}
    />
  );
}

function MediaThumbnailIcon(props: { video: boolean; className?: string }) {
  const Icon = props.video ? FilmStripIcon : ImageIcon;
  return (
    <span
      className={props.className}
      data-media-thumbnail-fallback={props.video ? "video" : "image"}
      aria-hidden="true"
    >
      <Icon className="h-1/3 w-1/3 max-h-8 max-w-8" />
    </span>
  );
}

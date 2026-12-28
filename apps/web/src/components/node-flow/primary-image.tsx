import type { NodeFlowMedia } from "@repo/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { buildCdnImageUrl } from "@/lib/cdn-transform";
import { shouldShowPrimaryImageError } from "@/lib/media-load-error";
import { getNodeFlowImageDisplayPreset } from "@/lib/node-flow-image-display";
import { cn } from "@/lib/utils";
import { NodeFlowMediaLoadError } from "./media-load-error";
import { createPrimaryImageState, type PrimaryImageFrame } from "./primary-image-state";

interface PrimaryImageProps {
  media: Pick<NodeFlowMedia, "id" | "url">;
  alt: string;
  zoom: number;
  onImageLoad: (
    media: Pick<NodeFlowMedia, "id" | "url">,
    dimensions: { width: number; height: number },
  ) => void;
}

function afterTwoFrames(commit: () => void) {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(commit);
  });
  return () => cancelAnimationFrame(frame);
}

/**
 * Switching a display variant never changes canonical media.
 * Retry keys the state machine by attempt so only the same display URL is remounted.
 */
export function NodeFlowPrimaryImage({ media, alt, zoom, onImageLoad }: PrimaryImageProps) {
  const mediaKey = `${media.id}:${media.url}`;
  const [retry, setRetry] = useState<{ attempt: number; mediaKey: string; src: string | null }>({
    attempt: 0,
    mediaKey,
    src: null,
  });
  const displaySrc = buildCdnImageUrl(media.url, {
    preset: getNodeFlowImageDisplayPreset(zoom),
  });
  const retrySrc = retry.mediaKey === mediaKey ? retry.src : null;
  return (
    <PrimaryImageAttempt
      key={retry.attempt}
      media={media}
      alt={alt}
      src={retrySrc ?? displaySrc}
      onImageLoad={onImageLoad}
      onLoadSucceeded={() => {
        setRetry((current) => (current.src === null ? current : { ...current, src: null }));
      }}
      onRetry={(failedSrc) => {
        setRetry((current) => ({ attempt: current.attempt + 1, mediaKey, src: failedSrc }));
      }}
    />
  );
}

interface PrimaryImageAttemptProps {
  media: Pick<NodeFlowMedia, "id" | "url">;
  alt: string;
  src: string;
  onImageLoad: PrimaryImageProps["onImageLoad"];
  onLoadSucceeded: () => void;
  onRetry: (failedSrc: string) => void;
}

function PrimaryImageAttempt({
  media,
  alt,
  src,
  onImageLoad,
  onLoadSucceeded,
  onRetry,
}: PrimaryImageAttemptProps) {
  const { t } = useTranslation("nodeFlow");
  const liveLoad = useRef(onImageLoad);
  liveLoad.current = onImageLoad;
  const loadedRequests = useRef(new Set<number>());
  // Retry remounts exactly the URL that failed; the alert stays until a load succeeds.
  const [failure, setFailure] = useState<{ src: string } | null>(null);
  // Failed frames stay hidden even after a later frame replaces them, so no broken glyph shows.
  const [hiddenRequests, setHiddenRequests] = useState<ReadonlySet<number>>(() => new Set());
  const [frames, setFrames] = useState<readonly PrimaryImageFrame[]>(() => [
    { requestId: 0, src, media: { ...media }, phase: "current" },
  ]);
  const [state] = useState(() =>
    createPrimaryImageState(
      { src, media: { ...media } },
      { change: setFrames, load: (identity, dimensions) => liveLoad.current(identity, dimensions) },
      {
        afterTwoFrames,
        afterFade: (cleanup) => {
          const timer = setTimeout(cleanup, 180);
          return () => clearTimeout(timer);
        },
      },
    ),
  );
  useLayoutEffect(() => {
    state.activate();
    return () => state.dispose();
  }, [state]);
  useLayoutEffect(() => {
    state.desire({ src, media: { id: media.id, url: media.url } });
  }, [state, src, media.id, media.url]);
  return (
    <>
      {frames.map((frame) => (
        <CdnImage
          key={frame.requestId}
          src={frame.src}
          alt={frame.phase === "current" ? alt : ""}
          aria-hidden={frame.phase !== "current"}
          draggable={false}
          className={cn(
            "absolute inset-0 block h-full w-full object-contain transition-opacity duration-[180ms] ease-out motion-reduce:transition-none",
            frame.phase === "current" && "z-[1]",
            frame.phase === "pending" && "pointer-events-none z-[2] opacity-0",
            frame.phase === "previous" && "pointer-events-none z-0",
            hiddenRequests.has(frame.requestId) && "invisible",
          )}
          data-primary-phase={frame.phase}
          data-primary-failed={hiddenRequests.has(frame.requestId) || undefined}
          data-primary-media-id={frame.media.id}
          onLoad={(event) => {
            const image = event.currentTarget;
            loadedRequests.current.add(frame.requestId);
            setFailure(null);
            onLoadSucceeded();
            void state.load(
              frame.requestId,
              { width: image.naturalWidth, height: image.naturalHeight },
              () => image.decode?.() ?? Promise.resolve(),
            );
          }}
          onError={() => {
            const framesBeforeFailure = frames;
            state.error(frame.requestId);
            // A successfully loaded fallback keeps the old image and stays silent; otherwise
            // the failure is visible and retry remounts this same URL.
            if (
              shouldShowPrimaryImageError(
                framesBeforeFailure,
                frame.requestId,
                loadedRequests.current,
              )
            ) {
              setFailure({ src: frame.src });
              if (frame.phase === "current")
                setHiddenRequests((current) =>
                  current.has(frame.requestId) ? current : new Set(current).add(frame.requestId),
                );
            }
          }}
        />
      ))}
      {failure && (
        <NodeFlowMediaLoadError
          message={t("media.loadFailed")}
          retryLabel={t("media.retry")}
          onRetry={() => onRetry(failure.src)}
        />
      )}
    </>
  );
}

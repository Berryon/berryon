import { WarningCircleIcon } from "@phosphor-icons/react";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import type { ShotMedia } from "@/lib/node-flow-shots";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { cn } from "@/lib/utils";

export function ShotThumbnail({
  image,
  video,
  fallback,
  className,
}: {
  image: ShotMedia | null;
  video?: ShotMedia | null;
  fallback?: string;
  className?: string;
}) {
  const running = image?.state === "running" || video?.state === "running";
  const failed = !running && (video?.state === "failed" || image?.state === "failed");
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-xs text-muted-foreground tabular-nums",
        className,
      )}
      data-shot-media={running ? "running" : failed ? "failed" : video?.url ? "video" : "image"}
    >
      {video?.url ? (
        <video
          src={nodeFlowVideoThumbnailUrl(video.url)}
          muted
          playsInline
          preload="metadata"
          className="size-full object-cover"
        />
      ) : image?.url ? (
        <OptimizedCdnImage
          src={image.url}
          preset="thumb"
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        !running && !failed && fallback
      )}
      {(running || failed) && (
        <span className="absolute inset-0 grid place-items-center bg-background/60 text-foreground">
          {running ? (
            <BerryOrbit className="size-4" />
          ) : (
            <WarningCircleIcon className="size-4 text-destructive" />
          )}
        </span>
      )}
    </span>
  );
}

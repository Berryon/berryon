import { PlayIcon } from "@phosphor-icons/react";
import { type FlowShowcaseSummary, resolveFlowShowcaseCopy } from "@repo/shared";
import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { badgeVariants } from "@/components/ui/badge";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { formatShowcaseNodeCountLine, formatShowcaseRuntime } from "@/lib/flow-showcase";
import { cn } from "@/lib/utils";

// One column on phones, two from `sm`, three from `lg` inside the wide content shell.
export const DEFAULT_COVER_SIZES = "(min-width: 64rem) 33vw, (min-width: 40rem) 50vw, 100vw";

interface FlowShowcaseCardProps {
  showcase: FlowShowcaseSummary;
  locale: string;
  onOpen: (showcase: FlowShowcaseSummary, trigger: HTMLButtonElement) => void;
  /** The first row holds the LCP image. */
  priority?: boolean;
  /** `sizes` for the cover; the gallery passes wider hints when few cards share the row. */
  coverSizes?: string;
}

/**
 * The preview `<video>`. Removing a media element from the DOM does not stop its download or free
 * its decoder, so the source is attached in the effect and released in its cleanup. Setup and
 * cleanup are symmetric on purpose: React StrictMode (dev) runs cleanup and setup once on the live
 * element, and a cleanup that detached the source without setup restoring it left the preview
 * blank under `pnpm dev`.
 */
function PreviewVideo({
  src,
  playing,
  onPlaying,
}: {
  src: string;
  playing: boolean;
  onPlaying: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.setAttribute("src", src);
    return () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);
  return (
    <video
      ref={ref}
      muted
      loop
      autoPlay
      playsInline
      preload="none"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={onPlaying}
      className={cn(
        "absolute inset-0 h-full w-full bg-black object-cover transition-opacity duration-200 motion-reduce:transition-none",
        playing ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

/**
 * A finished film. The cover is the resting state; hovering or keyboard-focusing the card plays
 * the film muted from the start in place, and leaving returns to the cover. The `<video>` only
 * exists while previewing, so idle cards download nothing but their cover. Reduced-motion users
 * get the cover only; they can still watch the film from the detail view.
 *
 * Markup: an `<article>` whose heading holds the one real button, stretched over the whole card
 * with `::after`. The runtime, style, admin badge and node-count line stay ordinary content that
 * assistive tech reads in order (and the button's description repeats), so nothing is flattened
 * into the button's name.
 */
export function FlowShowcaseCard({
  showcase,
  locale,
  onOpen,
  priority,
  coverSizes = DEFAULT_COVER_SIZES,
}: FlowShowcaseCardProps) {
  const { t } = useTranslation("nodeFlow");
  const reducedMotion = usePrefersReducedMotion();
  const copy = resolveFlowShowcaseCopy(showcase.copy, locale);
  const ids = useId();
  const loglineId = `${ids}-logline`;
  const runtimeId = `${ids}-runtime`;
  const badgesId = `${ids}-badges`;
  const countId = `${ids}-count`;
  const [previewing, setPreviewing] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  // Closing the detail view restores focus to this button programmatically; that is not the user
  // asking for a preview. The click that opened the dialog arms this, the next focus consumes it.
  const skipFocusPreview = useRef(false);

  const startPreview = () => setPreviewing(true);
  const stopPreview = () => {
    setPreviewing(false);
    setVideoPlaying(false);
  };
  // Touch has no hover: a tap should open the film, not start a preview that the tap then covers.
  const onPointerEnter = (event: PointerEvent<HTMLElement>) => {
    skipFocusPreview.current = false;
    if (event.pointerType !== "touch") startPreview();
  };
  const onFocus = () => {
    if (skipFocusPreview.current) skipFocusPreview.current = false;
    else startPreview();
  };
  const runtime = formatShowcaseRuntime(showcase.runtimeSeconds);
  const countLine = formatShowcaseNodeCountLine(showcase.nodeTypeCounts, ({ type, count }) =>
    t(`showcase.counts.${type}`, { count }),
  );
  const describedBy = [loglineId, runtimeId, badgesId, countLine ? countId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <article
      data-flow-showcase-card={showcase.id}
      data-previewing={previewing && !reducedMotion ? "" : undefined}
      onPointerEnter={onPointerEnter}
      onPointerLeave={stopPreview}
      className="group relative h-full overflow-hidden rounded-xl border border-border/80 bg-card/80 text-left transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-accent/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-video overflow-hidden bg-muted/30">
        <OptimizedCdnImage
          preset="previewCard"
          largerPreset="previewLarge"
          sizes={coverSizes}
          src={showcase.coverUrl}
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          width={640}
          height={360}
          className="h-full w-full object-cover"
        />
        {previewing && !reducedMotion && (
          <PreviewVideo
            src={showcase.filmUrl}
            playing={videoPlaying}
            onPlaying={() => setVideoPlaying(true)}
          />
        )}
        {/* Quiet cue that the card plays the film: shown on hover or focus, gone once it plays. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid place-items-center"
        >
          <span
            className={cn(
              "grid size-11 place-items-center rounded-full bg-background/70 text-foreground opacity-0 backdrop-blur-sm transition-opacity duration-200 motion-reduce:transition-none",
              !videoPlaying && "group-hover:opacity-100 group-has-[:focus-visible]:opacity-100",
            )}
          >
            <PlayIcon weight="fill" className="size-5 translate-x-px" />
          </span>
        </span>
        <span className="absolute right-2 bottom-2 rounded-md bg-background/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground backdrop-blur-sm">
          <span aria-hidden="true">{runtime}</span>
          <span id={runtimeId} className="sr-only">
            {t("showcase.card.runtime", { time: runtime })}
          </span>
        </span>
      </div>
      <div className="space-y-2 p-3.5">
        <div id={badgesId} className="flex min-w-0 flex-nowrap items-center gap-1.5">
          <span
            title={copy.style}
            className={cn(badgeVariants({ variant: "outline" }), "min-w-0 max-w-full font-medium")}
          >
            <span className="truncate">{copy.style}</span>
          </span>
          {showcase.visibility === "admin" && (
            <span className={cn(badgeVariants({ variant: "secondary" }), "shrink-0")}>
              {t("showcase.adminOnly")}
            </span>
          )}
        </div>
        <h2 className="text-sm font-medium text-foreground">
          <button
            type="button"
            aria-describedby={describedBy}
            aria-haspopup="dialog"
            onClick={(event) => {
              // The dialog plays this film with sound; the muted preview must not keep decoding
              // behind it, and the focus restored on close must not restart it.
              stopPreview();
              skipFocusPreview.current = true;
              onOpen(showcase, event.currentTarget);
            }}
            onFocus={onFocus}
            onBlur={stopPreview}
            className="line-clamp-1 w-full text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-hidden"
          >
            {copy.title}
          </button>
        </h2>
        <p id={loglineId} className="line-clamp-2 text-sm leading-5 text-muted-foreground">
          {copy.logline}
        </p>
        {countLine && (
          <p id={countId} className="text-xs text-muted-foreground/80">
            {countLine}
          </p>
        )}
      </div>
    </article>
  );
}

export function FlowShowcaseCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/70">
      <Skeleton className="aspect-video" />
      <div className="space-y-2.5 p-3.5">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-3.5 w-full rounded" />
        <Skeleton className="h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

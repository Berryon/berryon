import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";

export type CompareBackdrop = "checkerboard" | "dark";

type Props = {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel: string;
  afterLabel: string;
  ariaLabel: string;
  cutout?: boolean;
  backdrop?: CompareBackdrop;
  fit?: "cover" | "contain";
  initialSplit?: number;
  className?: string;
  onAfterLoad?: (dimensions: { width: number; height: number }) => void;
};

function resolveAfterBackdrop(cutout: boolean, backdrop: CompareBackdrop) {
  if (!cutout) return "";
  return backdrop === "dark" ? "cutout-backdrop-dark" : "cutout-checkerboard";
}

export function ToolCompareStage({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
  ariaLabel,
  cutout = false,
  backdrop = "checkerboard",
  fit = "cover",
  initialSplit = 42,
  className,
  onAfterLoad,
}: Props) {
  const pairKey = `${beforeSrc}::${afterSrc}`;
  const [split, setSplit] = useState(initialSplit);
  const [loaded, setLoaded] = useState<{ key: string; before: boolean; after: boolean }>({
    key: pairKey,
    before: false,
    after: false,
  });

  const beforeLoaded = loaded.key === pairKey && loaded.before;
  const afterLoaded = loaded.key === pairKey && loaded.after;
  const ready = beforeLoaded && afterLoaded;

  function markLoaded(side: "before" | "after") {
    setLoaded((previous) => {
      const base =
        previous.key === pairKey ? previous : { key: pairKey, before: false, after: false };
      return { ...base, [side]: true };
    });
  }

  return (
    <div
      data-tool-compare-stage
      className={cn(
        "relative aspect-[4/3] w-full select-none overflow-hidden rounded-xl border border-border/70 bg-muted/40",
        className,
      )}
    >
      {!ready && <div aria-hidden={true} className="absolute inset-0 animate-pulse bg-muted" />}

      <div className={cn("absolute inset-0", resolveAfterBackdrop(cutout, backdrop))}>
        <CdnImage
          key={`after-${afterSrc}`}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0 && !afterLoaded) {
              markLoaded("after");
              onAfterLoad?.({ width: node.naturalWidth, height: node.naturalHeight });
            }
          }}
          src={afterSrc}
          alt={afterLabel}
          loading="eager"
          decoding="async"
          onLoad={(event) => {
            markLoaded("after");
            onAfterLoad?.({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            });
          }}
          onError={() => markLoaded("after")}
          className={cn(
            "h-full w-full transition-opacity duration-200",
            fit === "contain" ? "object-contain" : "object-cover",
            afterLoaded ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <div
        className="pointer-events-none absolute inset-0 overflow-hidden bg-muted/20"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      >
        <CdnImage
          key={`before-${beforeSrc}`}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0 && !beforeLoaded) {
              markLoaded("before");
            }
          }}
          src={beforeSrc}
          alt=""
          aria-hidden={true}
          loading="eager"
          decoding="async"
          onLoad={() => markLoaded("before")}
          onError={() => markLoaded("before")}
          className={cn(
            "h-full w-full transition-opacity duration-200",
            fit === "contain" ? "object-contain" : "object-cover",
            beforeLoaded ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <span
        className={cn(
          "pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-border/60 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-xs transition-opacity",
          split < 14 ? "opacity-35" : "opacity-100",
        )}
      >
        {beforeLabel}
      </span>
      <span
        className={cn(
          "pointer-events-none absolute right-3 top-3 z-10 rounded-full border border-border/60 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-xs transition-opacity",
          split > 86 ? "opacity-35" : "opacity-100",
        )}
      >
        {afterLabel}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={split}
        onChange={(event) => setSplit(Number(event.currentTarget.value))}
        aria-label={ariaLabel}
        data-tool-compare-slider
        className="peer absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        style={{ touchAction: "pan-y" }}
      />

      <div
        aria-hidden={true}
        className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-foreground/90 shadow-xs"
        style={{ left: `${split}%` }}
      />
      <div
        aria-hidden={true}
        className="pointer-events-none absolute top-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-foreground/75 bg-background/90 text-foreground shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
        style={{ left: `clamp(18px, ${split}%, calc(100% - 18px))` }}
      >
        <CaretLeft size={10} weight="bold" />
        <CaretRight size={10} weight="bold" />
      </div>
    </div>
  );
}

import { type ImgHTMLAttributes, useEffect, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";

export type CutoutBackdrop = "checkerboard" | "dark";

function cutoutBackdropClass(backdrop?: CutoutBackdrop) {
  if (backdrop === "checkerboard") return "cutout-checkerboard";
  if (backdrop === "dark") return "cutout-backdrop-dark";
  return "";
}

export function ImageComparisonSlider({
  after,
  afterBackdrop,
  afterLabel,
  ariaLabel,
  before,
  beforeLabel,
  testId,
  aspectRatio = "1 / 1",
  className = "",
}: {
  after: ImgHTMLAttributes<HTMLImageElement>;
  afterBackdrop?: CutoutBackdrop;
  afterLabel: string;
  ariaLabel: string;
  before: ImgHTMLAttributes<HTMLImageElement>;
  beforeLabel: string;
  testId?: string;
  aspectRatio?: string;
  className?: string;
}) {
  const [reveal, setReveal] = useState(50);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  if (!hydrated) {
    return (
      <figure
        className={`overflow-hidden rounded-xl bg-card ${className}`}
        style={{ aspectRatio }}
        data-testid={testId}
      >
        <div
          className="grid h-full grid-cols-2 gap-px bg-border"
          data-testid="image-comparison-fallback"
        >
          {[
            { image: before, label: beforeLabel },
            { image: after, label: afterLabel },
          ].map(({ image, label }, index) => (
            <figure
              className={`relative min-h-0 min-w-0 ${
                index === 1 && afterBackdrop ? cutoutBackdropClass(afterBackdrop) : "bg-card"
              }`}
              key={index === 0 ? "before" : "after"}
            >
              <div className="h-full overflow-hidden">
                <CdnImage
                  {...image}
                  alt={image.alt ?? ""}
                  className="h-full w-full object-contain"
                />
              </div>
              <figcaption className="absolute inset-x-0 bottom-0 bg-background/80 px-3 py-2 font-bold text-[0.68rem] text-muted-foreground">
                {label}
              </figcaption>
            </figure>
          ))}
        </div>
      </figure>
    );
  }

  return (
    <figure
      className={`relative overflow-hidden rounded-xl bg-card focus-within:ring-2 focus-within:ring-foreground/45 focus-within:ring-inset ${className}`}
      style={{ aspectRatio }}
      data-testid={testId}
    >
      <CdnImage {...before} alt={before.alt ?? ""} className="h-full w-full object-cover" />
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden ${cutoutBackdropClass(afterBackdrop)}`}
        style={{ clipPath: `inset(0 ${100 - reveal}% 0 0)` }}
      >
        <CdnImage {...after} alt={after.alt ?? ""} className="h-full w-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between text-[0.68rem] font-bold">
        <span className="rounded-md border border-border bg-background/80 px-2 py-1">
          {afterLabel}
        </span>
        <span className="rounded-md border border-border bg-background/80 px-2 py-1">
          {beforeLabel}
        </span>
      </div>
      <div
        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-foreground"
        style={{ left: `${reveal}%` }}
      >
        <span className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 grid h-10 w-10 place-items-center rounded-full border border-border bg-background/90 shadow-xl">
          <span className="h-4 w-4 rounded-full border-foreground/80 border-x-2" />
        </span>
      </div>
      <input
        aria-label={ariaLabel}
        className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        style={{ touchAction: "pan-y" }}
        max="100"
        min="0"
        onChange={(event) => setReveal(Number(event.currentTarget.value))}
        type="range"
        value={reveal}
      />
    </figure>
  );
}

import { FrameCorners } from "@phosphor-icons/react";
import type { CSSProperties } from "react";

export type StageViewfinderSpec = {
  aspectRatioCss: string;
  displayRatio: string;
  orientation: "landscape" | "portrait" | "square";
  style: CSSProperties;
};

/**
 * Resolves a raw aspect ratio string (e.g. "16:9", "9 / 16", "auto") into bounded
 * viewfinder CSS dimensions so the dashed frame stays centered inside the studio stage
 * without clipping or stretching its container.
 */
export function resolveStageViewfinderSpec(aspectRatio: string): StageViewfinderSpec {
  const trimmed = aspectRatio.trim();
  const normalized = trimmed.toLowerCase();
  if (!trimmed || normalized === "auto") {
    return {
      aspectRatioCss: "16 / 9",
      displayRatio: "Auto",
      orientation: "landscape",
      style: {
        aspectRatio: "16 / 9",
        maxHeight: "82%",
        width: "min(84%, 32rem)",
      },
    };
  }

  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
  const width = match ? Number(match[1]) : 16;
  const height = match ? Number(match[2]) : 9;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 16;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 9;
  const ratio = safeWidth / safeHeight;
  const aspectRatioCss = `${safeWidth} / ${safeHeight}`;
  const displayRatio = match ? `${match[1]}:${match[2]}` : trimmed;

  if (ratio >= 1.65) {
    return {
      aspectRatioCss,
      displayRatio,
      orientation: "landscape",
      style: {
        aspectRatio: aspectRatioCss,
        maxHeight: "82%",
        width: "min(86%, 34rem)",
      },
    };
  }
  if (ratio > 1.05) {
    return {
      aspectRatioCss,
      displayRatio,
      orientation: "landscape",
      style: {
        aspectRatio: aspectRatioCss,
        maxHeight: "82%",
        width: "min(76%, 28rem)",
      },
    };
  }
  if (ratio >= 0.95) {
    return {
      aspectRatioCss,
      displayRatio,
      orientation: "square",
      style: {
        aspectRatio: aspectRatioCss,
        maxHeight: "82%",
        width: "min(62%, 21rem)",
      },
    };
  }
  return {
    aspectRatioCss,
    displayRatio,
    orientation: "portrait",
    style: {
      aspectRatio: aspectRatioCss,
      height: "min(86%, 24rem)",
      maxWidth: "82%",
    },
  };
}

type Props = {
  aspectRatio: string;
  label: string;
  tone: "dark" | "light";
};

/** Live dashed aspect-ratio viewfinder shown in empty studio preview stages. */
export function PublicStageViewfinder({ aspectRatio, label, tone }: Props) {
  const spec = resolveStageViewfinderSpec(aspectRatio);
  const frameClass =
    tone === "dark"
      ? "border-white/22 bg-white/[0.03] text-white/70"
      : "border-foreground/22 bg-background/55 text-muted-foreground";
  const badgeClass =
    tone === "dark"
      ? "border-white/15 bg-white/[0.08] text-white/90"
      : "border-border/80 bg-background/90 text-foreground/85";

  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed px-5 py-4 text-center transition-[width,height] duration-200 ease-out ${frameClass}`}
      data-aspect-ratio={spec.displayRatio}
      data-orientation={spec.orientation}
      data-testid="public-stage-viewfinder"
      style={spec.style}
    >
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium text-[11px] tracking-wide ${badgeClass}`}
      >
        <FrameCorners className="h-3.5 w-3.5 shrink-0" />
        {spec.displayRatio}
      </span>
      <p className="max-w-[18rem] text-xs leading-5">{label}</p>
    </div>
  );
}

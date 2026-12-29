import { memo, useMemo } from "react";
import { type AudioPeaks, waveformBars } from "@/lib/audio-peaks";

const BAR_PITCH = 4;
const BAR_WIDTH = 2;
const MAX_BARS = 4_000;

export const Waveform = memo(function Waveform({
  peaks,
  seconds,
  width,
  height,
  level,
  className,
}: {
  peaks?: AudioPeaks;
  seconds: number;
  width: number;
  height: number;
  level?: (time: number) => number;
  className?: string;
}) {
  const path = useMemo(() => {
    const bars = Math.max(1, Math.min(MAX_BARS, Math.floor(width / BAR_PITCH)));
    const pitch = width / bars;
    return waveformBars(peaks, { bars, seconds, level })
      .map((value, index) => {
        const length = Math.max(0.01, value * (height - BAR_WIDTH));
        return `M${((index + 0.5) * pitch).toFixed(1)} ${((height - length) / 2).toFixed(2)}v${length.toFixed(2)}`;
      })
      .join("");
  }, [peaks, seconds, width, height, level]);
  return (
    <svg
      aria-hidden
      data-film-waveform={peaks ? "ready" : "flat"}
      width={width}
      height={height}
      className={className}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={BAR_WIDTH}
        strokeLinecap="round"
      />
    </svg>
  );
});

import {
  DownloadSimpleIcon,
  FloppyDiskIcon,
  PauseIcon,
  PlayIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { zoomStable } from "@/components/canvas/media-label-view";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import {
  computeNodeFlowAudioWaveform,
  formatNodeFlowAudioDuration,
  NODE_FLOW_AUDIO_WAVEFORM_BARS,
} from "@/lib/node-flow-audio-node";
import { cn } from "@/lib/utils";
import { useOptionalNodeFlowUI } from "./context";

export interface NodeFlowAudioNodeCardProps {
  node: NodeFlowNode;
  locked?: boolean;
  onDownload?: (node: NodeFlowNode) => void;
  onSave?: (node: NodeFlowNode) => void;
  /** Test/embedding injection replacing the fetch + AudioContext decode. */
  loadPeaks?: (url: string) => Promise<number[]>;
}

const LABEL = { fontSize: `min(max(12px, ${zoomStable(11)}), 28px)` };
const ACTION = { width: `min(${zoomStable(28)}, 60px)`, height: `min(${zoomStable(28)}, 60px)` };

const waveformBuckets = Array.from(
  { length: NODE_FLOW_AUDIO_WAVEFORM_BARS },
  (_, bucket) => bucket,
);

function placeholderBars(): number[] {
  return Array.from({ length: NODE_FLOW_AUDIO_WAVEFORM_BARS }, (_, index) => {
    const wave = Math.abs(Math.sin((index + 1) * 0.62)) * 0.75;
    return Math.max(0.12, Math.min(1, wave + 0.18));
  });
}

async function defaultLoadPeaks(url: string): Promise<number[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Audio fetch failed");
  const buffer = await response.arrayBuffer();
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) throw new Error("AudioContext is unavailable");
  const context = new AudioContextCtor();
  try {
    const decoded = await context.decodeAudioData(buffer);
    const channel = decoded.getChannelData(0);
    return computeNodeFlowAudioWaveform(channel, NODE_FLOW_AUDIO_WAVEFORM_BARS);
  } finally {
    void context.close?.();
  }
}

/**
 * D06 audio node card: waveform preview, custom play/pause, current/total time and
 * download/save actions. Purely presentational — playback stays local to the CDN media and the
 * host owns downloading/saving; the waveform falls back to a deterministic pattern when decoding
 * fails (CORS/AudioContext unavailable).
 */
export function NodeFlowAudioNodeCard({
  node,
  locked = false,
  onDownload,
  onSave,
  loadPeaks,
}: NodeFlowAudioNodeCardProps) {
  const { t } = useTranslation("nodeFlow");
  const generating = useOptionalNodeFlowUI()?.isNodeSubmitting?.(node.id);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [bars, setBars] = useState<number[]>(placeholderBars);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const url = node.media?.url ?? null;
  const loadPeaksRef = useRef(loadPeaks ?? defaultLoadPeaks);
  loadPeaksRef.current = loadPeaks ?? defaultLoadPeaks;

  useEffect(() => {
    if (!url) return;
    let alive = true;
    setBars(placeholderBars());
    loadPeaksRef
      .current(url)
      .then((peaks) => {
        if (!alive) return;
        const next = computeNodeFlowAudioWaveform(peaks, NODE_FLOW_AUDIO_WAVEFORM_BARS);
        setBars(next.length > 0 ? next : placeholderBars());
      })
      .catch(() => {
        if (alive) setBars(placeholderBars());
      });
    return () => {
      alive = false;
    };
  }, [url]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || locked) return;
    try {
      if (playing) {
        audio.pause();
        setPlaying(false);
        return;
      }
      const result = audio.play();
      if (result && typeof result.catch === "function") void result.catch(() => setPlaying(false));
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const label = playing ? t("audioNode.pause") : t("audioNode.play");
  if (!url) {
    return (
      <div
        className="flex h-full w-full items-center justify-center gap-2 px-4 text-muted-foreground"
        style={LABEL}
        data-audio-node="true"
      >
        {generating ? <BerryOrbit /> : <WaveformIcon size={18} aria-hidden />}
        <span>{t(generating ? "audioNode.generating" : "audioNode.empty")}</span>
      </div>
    );
  }
  const progress = duration > 0 ? currentTime / duration : 0;
  const actions = [
    { kind: "download", icon: DownloadSimpleIcon, run: onDownload },
    { kind: "save", icon: FloppyDiskIcon, run: onSave },
  ] as const;
  return (
    <div className="flex h-full w-full items-center gap-3 px-4" data-audio-node="true">
      {/* biome-ignore lint/a11y/useMediaCaption: generated/uploaded audio has no caption track */}
      <audio
        ref={audioRef}
        data-audio-node-player="true"
        className="hidden"
        src={url}
        preload="metadata"
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime || 0)}
        onLoadedMetadata={(event) => {
          const next = event.currentTarget.duration;
          if (Number.isFinite(next) && next > 0) setDuration(next);
        }}
        onDurationChange={(event) => {
          const next = event.currentTarget.duration;
          if (Number.isFinite(next) && next > 0) setDuration(next);
        }}
        onEnded={() => setPlaying(false)}
      />
      <Button
        type="button"
        variant="secondary"
        size="icon"
        className="nodrag size-10 shrink-0 rounded-full"
        data-audio-play="true"
        aria-label={label}
        title={label}
        disabled={locked}
        onClick={togglePlay}
      >
        {playing ? <PauseIcon weight="fill" aria-hidden /> : <PlayIcon weight="fill" aria-hidden />}
      </Button>
      <div
        className="flex h-10 min-w-0 flex-1 items-center gap-0.5"
        data-audio-wave="true"
        aria-hidden
      >
        {waveformBuckets.map((bucket) => (
          <span
            key={bucket}
            className={cn(
              "min-w-px flex-1 rounded-full",
              (bucket + 0.5) / waveformBuckets.length <= progress
                ? "bg-foreground"
                : "bg-foreground/30",
            )}
            style={{ height: `${Math.max(8, Math.round(bars[bucket] * 100))}%` }}
          />
        ))}
      </div>
      <div className="flex shrink-0 flex-col items-end" style={{ gap: zoomStable(2) }}>
        {generating ? (
          <span className="flex items-center gap-1.5" style={LABEL}>
            <BerryOrbit />
            {t("audioNode.generating")}
          </span>
        ) : (
          <span className="text-muted-foreground tabular-nums" style={LABEL} data-audio-time="true">
            {formatNodeFlowAudioDuration(currentTime)} / {formatNodeFlowAudioDuration(duration)}
          </span>
        )}
        <div className="hidden group-focus-within/node:flex group-hover/node:flex">
          {actions
            .filter((action) => action.run)
            .map(({ kind, icon: Glyph, run }) => (
              <Button
                key={kind}
                type="button"
                variant="ghost"
                size="icon"
                className="nodrag text-muted-foreground hover:text-foreground"
                style={ACTION}
                data-audio-action={kind}
                aria-label={t(`audioNode.${kind}`)}
                title={t(`audioNode.${kind}`)}
                disabled={locked || !run}
                onClick={() => run?.(node)}
              >
                <Glyph style={{ width: "57%", height: "57%" }} aria-hidden />
              </Button>
            ))}
        </div>
      </div>
    </div>
  );
}

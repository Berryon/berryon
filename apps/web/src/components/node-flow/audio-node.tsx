import { DownloadSimpleIcon, FloppyDiskIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  computeNodeFlowAudioWaveform,
  formatNodeFlowAudioDuration,
  NODE_FLOW_AUDIO_WAVEFORM_BARS,
} from "@/lib/node-flow-audio-node";
import { useOptionalNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";
import "./audio-node.css";

export interface NodeFlowAudioNodeCardProps {
  node: NodeFlowNode;
  locked?: boolean;
  onDownload?: (node: NodeFlowNode) => void;
  onSave?: (node: NodeFlowNode) => void;
  /** Test/embedding injection replacing the fetch + AudioContext decode. */
  loadPeaks?: (url: string) => Promise<number[]>;
}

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

  if (!url) {
    return (
      <div className="nf-audio-node nf-audio-node-empty" data-audio-node="true">
        <FlowIcon name="audio-node" />
        <p className="nf-audio-node-empty-text">
          {t(generating ? "audioNode.generating" : "audioNode.empty")}
        </p>
      </div>
    );
  }

  return (
    <div className="nf-audio-node" data-audio-node="true">
      <p className="nf-audio-node-title">
        {generating ? t("audioNode.generating") : node.title || t("audioNode.title")}
      </p>
      {/* biome-ignore lint/a11y/useMediaCaption: generated/uploaded audio has no caption track */}
      <audio
        ref={audioRef}
        data-audio-node-player="true"
        className="nf-audio-node-player"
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
      <div className="nf-audio-node-controls">
        <button
          type="button"
          className="nf-audio-node-play"
          data-audio-play="true"
          aria-label={playing ? t("audioNode.pause") : t("audioNode.play")}
          title={playing ? t("audioNode.pause") : t("audioNode.play")}
          disabled={locked}
          onClick={togglePlay}
        >
          {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
        </button>
        <span className="nf-audio-node-time" data-audio-time="true">
          {formatNodeFlowAudioDuration(currentTime)} / {formatNodeFlowAudioDuration(duration)}
        </span>
      </div>
      <div className="nf-audio-node-wave" data-audio-wave="true" aria-hidden>
        {waveformBuckets.map((bucket) => (
          <span
            key={bucket}
            className="nf-audio-node-bar"
            style={{ height: `${Math.max(4, Math.round(bars[bucket] * 100))}%` }}
          />
        ))}
      </div>
      <div className="nf-audio-node-actions">
        <button
          type="button"
          className="nf-audio-node-action"
          data-audio-download="true"
          aria-label={t("audioNode.download")}
          title={t("audioNode.download")}
          disabled={locked || !onDownload}
          onClick={() => onDownload?.(node)}
        >
          <DownloadSimpleIcon aria-hidden />
        </button>
        <button
          type="button"
          className="nf-audio-node-action"
          data-audio-save="true"
          aria-label={t("audioNode.save")}
          title={t("audioNode.save")}
          disabled={locked || !onSave}
          onClick={() => onSave?.(node)}
        >
          <FloppyDiskIcon aria-hidden />
        </button>
      </div>
    </div>
  );
}

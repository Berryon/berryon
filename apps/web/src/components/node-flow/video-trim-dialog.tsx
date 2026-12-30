import type { NodeFlowNode } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CanvasPlayerHandle } from "@/components/canvas/canvas-media-session";
import { ComposerModeTabs } from "@/components/canvas/video-input-mode-select";
import { Shimmer } from "@/components/ui/shimmer";
import {
  describeNodeFlowVideoSegments,
  detectNodeFlowVideoCuts,
  type NodeFlowVideoSegment,
} from "@/lib/node-flow-video-cut";
import { MediaToolDialog, ToolField, ToolRange } from "./media-tool-dialog";
import { ToolVideoPreview } from "./tool-video-preview";

const SAMPLE_INTERVAL_SECONDS = 0.5;
const SAMPLE_FPS = 1 / SAMPLE_INTERVAL_SECONDS;
const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 36;

export type NodeFlowVideoTrimMode = "trim" | "smart";

export interface NodeFlowVideoTrimDialogProps {
  node: NodeFlowNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locked?: boolean;
  /** Host creates the trim node(s) (upload + insert); the dialog only collects the segments. */
  onCreateSegments: (
    node: NodeFlowNode,
    segments: NodeFlowVideoSegment[],
    mode: NodeFlowVideoTrimMode,
  ) => Promise<void>;
  /** Test/embedding injection replacing the browser frame sampler. */
  detectCuts?: (url: string) => Promise<{ duration: number; cutTimes: number[] }>;
}

function formatSeconds(value: number): string {
  return Number.isFinite(value) ? Math.max(0, value).toFixed(2) : "0.00";
}

/**
 * Downscaled grayscale pixels are the frame signature (not a histogram): histogram-distance misses
 * hard cuts between scenes that share a palette, while the local pixel difference reacts to the
 * composition change. The detector normalizes every pair independently, so values stay in [0,1].
 */
function grayPixels(pixels: Uint8ClampedArray): number[] {
  const signature: number[] = [];
  for (let offset = 0; offset + 3 < pixels.length; offset += 4) {
    const red = pixels[offset] ?? 0;
    const green = pixels[offset + 1] ?? 0;
    const blue = pixels[offset + 2] ?? 0;
    signature.push((red * 0.299 + green * 0.587 + blue * 0.114) / 255);
  }
  return signature;
}

/** Seek a hidden video and wait for the presented frame; resolves after a frame callback. */
function sampleFrame(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    // A stalled seek must not keep the analysis spinner forever.
    const timer = setTimeout(finish, 4_000);
    const done = () => {
      if ("requestVideoFrameCallback" in video) {
        video.requestVideoFrameCallback(() => finish());
      } else {
        requestAnimationFrame(finish);
      }
    };
    video.addEventListener("seeked", done, { once: true });
    video.addEventListener("error", finish, { once: true });
    try {
      video.currentTime = time;
    } catch {
      finish();
    }
  });
}

/**
 * Default local smart-cut sampler: 2 fps frames drawn to a 64x36 canvas, converted to grayscale
 * spatial signatures and handed to the pure cut detector. No network/provider calls — the video is
 * CDN media.
 */
export async function sampleNodeFlowVideoCuts(
  url: string,
): Promise<{ duration: number; cutTimes: number[] }> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Video metadata timed out")), 15_000);
    video.addEventListener(
      "loadedmetadata",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    video.addEventListener(
      "error",
      () => {
        clearTimeout(timer);
        reject(new Error("Video could not be loaded"));
      },
      { once: true },
    );
  });
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) return { duration: 0, cutTimes: [] };
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  const signatures: number[][] = [];
  for (let time = 0; time <= duration; time += SAMPLE_INTERVAL_SECONDS) {
    await sampleFrame(video, Math.min(time, Math.max(0, duration - 0.01)));
    context.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    signatures.push(grayPixels(context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data));
  }
  // Only report obvious cuts: the default threshold over-detects fast camera motion inside a shot,
  // while distinct scenes reliably exceed it.
  return {
    duration,
    cutTimes: detectNodeFlowVideoCuts(signatures, SAMPLE_FPS, duration, {
      threshold: 0.26,
      minSegmentSeconds: 1,
      peakProminence: 1.3,
    }),
  };
}

/**
 * D05 trim / smart-cut dialog. Trim mode exports one segment; smart mode samples the clip locally,
 * detects hard cuts and splits it into consecutive segments. The host receives the segments and
 * owns upload, insertion, progress and account state; the dialog never exports or generates.
 */
export function NodeFlowVideoTrimDialog({
  node,
  open,
  onOpenChange,
  locked = false,
  onCreateSegments,
  detectCuts,
}: NodeFlowVideoTrimDialogProps) {
  const { t } = useTranslation("nodeFlow");
  const [mode, setMode] = useState<NodeFlowVideoTrimMode>("trim");
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [segments, setSegments] = useState<NodeFlowVideoSegment[] | null>(null);
  const [cutCount, setCutCount] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const playerRef = useRef<CanvasPlayerHandle>(null);
  const created = useRef(false);
  const detectRef = useRef(detectCuts ?? sampleNodeFlowVideoCuts);
  detectRef.current = detectCuts ?? sampleNodeFlowVideoCuts;
  const url = node.media?.url ?? null;

  const initialDuration = node.media?.duration ?? node.draft.video?.duration ?? 0;
  useEffect(() => {
    if (!open) return;
    created.current = false;
    setMode("trim");
    setDuration(initialDuration);
    setTrimStart(0);
    setTrimEnd(initialDuration);
    setAnalyzing(false);
    setSegments(null);
    setCutCount(0);
    setError(null);
  }, [open, initialDuration]);

  const busy = creating;
  const durationLimit = duration > 0 ? duration : 1;
  const trimValid = duration > 0 && trimEnd > trimStart + 0.5;

  const applyMetadataDuration = (next: number) => {
    if (!Number.isFinite(next) || next <= 0) return;
    setDuration(next);
    setTrimEnd((current) => (current <= 0 || current > next ? next : current));
  };

  const analyze = async () => {
    if (!url || locked || analyzing || busy) return;
    setAnalyzing(true);
    setError(null);
    setSegments(null);
    setCutCount(0);
    try {
      const result = await detectRef.current(url);
      applyMetadataDuration(result.duration);
      setSegments(describeNodeFlowVideoSegments(result.cutTimes, result.duration));
      setCutCount(result.cutTimes.length);
    } catch {
      setError(t("videoTrim.failed"));
    } finally {
      setAnalyzing(false);
    }
  };

  const create = async (nextSegments: NodeFlowVideoSegment[], nextMode: NodeFlowVideoTrimMode) => {
    if (locked || creating || nextSegments.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      await onCreateSegments(node, nextSegments, nextMode);
      created.current = true;
      onOpenChange(false);
    } catch {
      setError(t("videoTrim.failed"));
    } finally {
      setCreating(false);
    }
  };

  const seek = (time: number) => {
    const player = playerRef.current;
    if (player) player.restore({ ...player.read(), currentTime: time, playing: false });
  };
  const points = [
    { key: "start", label: t("videoTrim.trimStart"), value: trimStart, set: setTrimStart },
    { key: "end", label: t("videoTrim.trimEnd"), value: trimEnd, set: setTrimEnd },
  ];

  if (!open) return null;

  const smart = mode === "smart";
  const canSplit = segments !== null && cutCount > 0;
  let submit = {
    label: t(creating ? "videoTrim.creating" : "videoTrim.confirmTrim"),
    disabled: !trimValid || locked || busy,
    onSubmit: () => void create([{ trimStart, trimEnd }], "trim"),
  };
  if (smart && canSplit)
    submit = {
      label: creating
        ? t("videoTrim.creating")
        : t("videoTrim.smartConfirm", { count: segments.length }),
      disabled: locked || busy,
      onSubmit: () => void create(segments, "smart"),
    };
  else if (smart)
    submit = {
      label: t("videoTrim.smartCut"),
      disabled: locked || busy || analyzing || !url,
      onSubmit: () => void analyze(),
    };

  return (
    <MediaToolDialog
      nodeId={node.id}
      title={t("videoTrim.title")}
      busy={busy}
      closable={!creating}
      onClose={() => onOpenChange(false)}
      dialogProps={{ "data-video-trim-dialog": "true" }}
      returnFocusTo={() =>
        created.current ? document.querySelector<HTMLElement>(".react-flow__node.selected") : null
      }
      error={
        error ??
        (!url
          ? t("videoTrim.failed")
          : !smart && !trimValid && duration > 0 && t("videoTrim.invalid"))
      }
      submit={submit}
      preview={
        url && (
          <ToolVideoPreview
            src={url}
            label={node.title || t("videoTrim.title")}
            width={node.media?.width}
            height={node.media?.height}
            durationHint={duration}
            playerRef={playerRef}
            onDuration={applyMetadataDuration}
          />
        )
      }
    >
      <ComposerModeTabs
        value={mode}
        onChange={setMode}
        disabled={busy}
        options={[
          { value: "trim", label: t("videoTrim.tabTrim") },
          { value: "smart", label: t("videoTrim.tabSmart") },
        ]}
      />
      {smart ? (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {segments
              ? t(cutCount === 0 ? "videoTrim.noCuts" : "videoTrim.cutsFound", { count: cutCount })
              : t("videoTrim.smartHint")}
          </p>
          {analyzing && (
            <Shimmer role="status" className="text-xs">
              {t("videoTrim.analyzing")}
            </Shimmer>
          )}
          {canSplit && (
            <ul className="grid gap-1">
              {segments.map((segment) => (
                <li key={`${segment.trimStart}-${segment.trimEnd}`}>
                  <button
                    type="button"
                    data-video-segment="true"
                    className="flex h-8 w-full items-center justify-between rounded-[7px] px-2.5 text-xs text-muted-foreground tabular-nums transition-colors hover:bg-accent/85 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => seek(segment.trimStart)}
                  >
                    <span>
                      {formatSeconds(segment.trimStart)}s – {formatSeconds(segment.trimEnd)}s
                    </span>
                    <span>{formatSeconds(segment.trimEnd - segment.trimStart)}s</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <ToolField
          label={t("videoTrim.length")}
          aside={`${formatSeconds(Math.max(0, trimEnd - trimStart))}s / ${formatSeconds(duration)}s`}
        >
          <div className="grid gap-4">
            {points.map((point) => (
              <ToolRange
                key={point.key}
                data-video-trim-point={point.key}
                label={point.label}
                value={Math.min(point.value, durationLimit)}
                min={0}
                max={durationLimit}
                step={0.1}
                format={(value) => `${value.toFixed(1)}s`}
                disabled={locked || busy}
                onChange={(value) => {
                  point.set(value);
                  seek(value);
                }}
              />
            ))}
          </div>
        </ToolField>
      )}
    </MediaToolDialog>
  );
}

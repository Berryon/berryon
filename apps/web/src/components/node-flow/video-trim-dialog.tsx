import { SpinnerGapIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  describeNodeFlowVideoSegments,
  detectNodeFlowVideoCuts,
  type NodeFlowVideoSegment,
} from "@/lib/node-flow-video-cut";
import "./video-trim-dialog.css";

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
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const detectRef = useRef(detectCuts ?? sampleNodeFlowVideoCuts);
  detectRef.current = detectCuts ?? sampleNodeFlowVideoCuts;
  const url = node.media?.url ?? null;

  const draftDuration = node.draft.video?.duration ?? 0;
  useEffect(() => {
    if (!open) return;
    setMode("trim");
    setDuration(draftDuration);
    setTrimStart(0);
    setTrimEnd(draftDuration);
    setAnalyzing(false);
    setSegments(null);
    setCutCount(0);
    setError(null);
  }, [open, draftDuration]);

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
    // The submit button becomes disabled while exporting.
    dialogRef.current?.focus({ preventScroll: true });
    setCreating(true);
    setError(null);
    try {
      await onCreateSegments(node, nextSegments, nextMode);
      onOpenChange(false);
    } catch {
      setError(t("videoTrim.failed"));
    } finally {
      setCreating(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={dialogRef}
        className="nf-video-trim-dialog"
        data-video-trim-dialog="true"
        style={{ zIndex: 61 }}
        aria-modal="true"
        hideCloseButton
        onOpenAutoFocus={() => {
          openerRef.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // Export selects the new node and unmounts the original node's toolbar.
          const target = openerRef.current?.isConnected
            ? openerRef.current
            : document.querySelector<HTMLElement>(".node-flow-canvas .react-flow__node.selected");
          target?.focus({ preventScroll: true });
        }}
        onEscapeKeyDown={(event) => {
          if (creating) event.preventDefault();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <header className="nf-video-trim-header">
          <DialogTitle className="nf-video-trim-heading">{t("videoTrim.title")}</DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-video-trim-close="true"
            aria-label={t("videoTrim.close")}
            disabled={creating}
            onClick={() => onOpenChange(false)}
          >
            <span aria-hidden="true">✕</span>
          </Button>
        </header>
        <div className="nf-video-trim-body">
          <div className="nf-video-trim-tabs">
            <Button
              type="button"
              size="sm"
              variant={mode === "trim" ? "secondary" : "ghost"}
              data-video-trim-mode="trim"
              disabled={busy}
              onClick={() => setMode("trim")}
            >
              {t("videoTrim.tabTrim")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "smart" ? "secondary" : "ghost"}
              data-video-trim-mode="smart"
              disabled={busy}
              onClick={() => setMode("smart")}
            >
              {t("videoTrim.tabSmart")}
            </Button>
          </div>
          {url ? (
            <video
              className="nf-video-trim-preview"
              data-video-trim-preview="true"
              src={url}
              muted
              playsInline
              preload="metadata"
              controls
              aria-label={node.title || t("videoTrim.title")}
              onLoadedMetadata={(event) => applyMetadataDuration(event.currentTarget.duration)}
            />
          ) : (
            <p className="nf-video-trim-hint">{t("videoTrim.failed")}</p>
          )}
          <p className="nf-video-trim-duration" data-video-trim-duration="true">
            {t("videoTrim.duration", { seconds: duration.toFixed(1) })}
          </p>
          {mode === "trim" ? (
            <div className="nf-video-trim-panel" data-video-trim-mode-panel="trim">
              <div className="nf-video-trim-field">
                <label className="nf-video-trim-label">
                  {t("videoTrim.trimStart")}
                  <input
                    type="number"
                    className="nf-video-trim-input"
                    data-video-trim-start="true"
                    min={0}
                    max={durationLimit}
                    step={0.1}
                    value={trimStart}
                    disabled={locked || busy}
                    onChange={(event) => setTrimStart(Number(event.target.value) || 0)}
                  />
                </label>
                <input
                  type="range"
                  className="nf-video-trim-range"
                  data-video-trim-range-start="true"
                  aria-label={t("videoTrim.trimStart")}
                  min={0}
                  max={durationLimit}
                  step={0.1}
                  value={Math.min(trimStart, durationLimit)}
                  disabled={locked || busy}
                  onChange={(event) => setTrimStart(Number(event.target.value))}
                />
              </div>
              <div className="nf-video-trim-field">
                <label className="nf-video-trim-label">
                  {t("videoTrim.trimEnd")}
                  <input
                    type="number"
                    className="nf-video-trim-input"
                    data-video-trim-end="true"
                    min={0}
                    max={durationLimit}
                    step={0.1}
                    value={trimEnd}
                    disabled={locked || busy}
                    onChange={(event) => setTrimEnd(Number(event.target.value) || 0)}
                  />
                </label>
                <input
                  type="range"
                  className="nf-video-trim-range"
                  data-video-trim-range-end="true"
                  aria-label={t("videoTrim.trimEnd")}
                  min={0}
                  max={durationLimit}
                  step={0.1}
                  value={Math.min(trimEnd, durationLimit)}
                  disabled={locked || busy}
                  onChange={(event) => setTrimEnd(Number(event.target.value))}
                />
              </div>
              {!trimValid && (
                <p className="nf-video-trim-invalid" data-video-trim-invalid="true">
                  {t("videoTrim.invalid")}
                </p>
              )}
              <Button
                type="button"
                data-video-trim-confirm="true"
                disabled={!trimValid || locked || busy}
                aria-busy={creating}
                onClick={() => void create([{ trimStart, trimEnd }], "trim")}
              >
                {creating ? t("videoTrim.creating") : t("videoTrim.confirmTrim")}
              </Button>
            </div>
          ) : (
            <div className="nf-video-trim-panel" data-video-trim-mode-panel="smart">
              <Button
                type="button"
                data-video-smart-cut="true"
                disabled={locked || busy || analyzing || !url}
                aria-busy={analyzing}
                onClick={() => void analyze()}
              >
                {analyzing ? t("videoTrim.analyzing") : t("videoTrim.smartCut")}
              </Button>
              {analyzing && (
                <p className="nf-video-trim-hint" data-video-smart-analyzing="true">
                  <SpinnerGapIcon aria-hidden /> {t("videoTrim.analyzing")}
                </p>
              )}
              {segments && (
                <div className="nf-video-trim-segments">
                  <p className="nf-video-trim-hint" data-video-smart-count="true">
                    {t("videoTrim.cutsFound", { count: cutCount })}
                  </p>
                  {cutCount === 0 ? (
                    <p className="nf-video-trim-hint" data-video-no-cuts="true">
                      {t("videoTrim.noCuts")}
                    </p>
                  ) : (
                    <ul className="nf-video-trim-segment-list">
                      {segments.map((segment) => (
                        <li
                          className="nf-video-trim-segment"
                          data-video-segment="true"
                          key={`${segment.trimStart}-${segment.trimEnd}`}
                        >
                          <span>
                            {formatSeconds(segment.trimStart)}s – {formatSeconds(segment.trimEnd)}s
                          </span>
                          <span>{formatSeconds(segment.trimEnd - segment.trimStart)}s</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Button
                    type="button"
                    data-video-smart-confirm="true"
                    disabled={locked || busy || cutCount === 0}
                    onClick={() => void create(segments, "smart")}
                  >
                    {t("videoTrim.smartConfirm", { count: segments.length })}
                  </Button>
                </div>
              )}
            </div>
          )}
          {creating && (
            <p className="nf-video-trim-hint" data-video-trim-creating="true">
              <SpinnerGapIcon aria-hidden /> {t("videoTrim.creating")}
            </p>
          )}
          {error && (
            <p className="nf-video-trim-error" role="alert" data-video-trim-error="true">
              <WarningCircleIcon aria-hidden /> {error}
            </p>
          )}
        </div>
        <footer className="nf-video-trim-footer">
          <Button
            type="button"
            variant="ghost"
            data-video-trim-cancel="true"
            disabled={creating}
            onClick={() => onOpenChange(false)}
          >
            {t("videoTrim.cancel")}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

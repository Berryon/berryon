import { UploadSimpleIcon } from "@phosphor-icons/react";
import {
  AUDIO_CLIP_MODELS,
  type AudioClipInput,
  formatCostUsd,
  type NodeFlowNode,
  quoteAudioClipMicroUsd,
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  type TtsModelId,
} from "@repo/shared";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { env } from "@/env";
import {
  defaultNodeFlowTtsVoiceId,
  listNodeFlowTtsModels,
  listNodeFlowTtsVoices,
  type NodeFlowTtsModel,
  type NodeFlowTtsVoice,
  nodeFlowTtsSupportsSpeed,
  nodeFlowTtsTextLimit,
  quoteNodeFlowTtsMicroUsd,
} from "@/lib/node-flow-tts";
import { usePricingTariffVersion } from "@/lib/pricing-tariffs-client";
import { useOptionalNodeFlowUI } from "./context";
import "./audio-node.css";

export type NodeFlowAudioGenerationInput =
  | AudioClipInput
  | {
      approvedMicroUsd?: number;
      model: TtsModelId;
      text: string;
      voiceId: string;
      speed: number;
      withSubtitles: boolean;
    };

export interface NodeFlowAudioNodePanelProps {
  node: NodeFlowNode;
  upstreamText?: string;
  locked?: boolean;
  generating?: boolean;
  error?: string;
  /** Optional test/embedding injection for the voice list (applies to the selected model). */
  voices?: NodeFlowTtsVoice[];
  /** Optional test/embedding injection for the model list. */
  models?: NodeFlowTtsModel[];
  onGenerate: (input: NodeFlowAudioGenerationInput) => void;
  onUpload: () => void;
  onClose?: () => void;
}

/** Keep the picked speed inside the provider-supported window shared with the API contract. */
function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, value));
}

const SPEED_RANGE_LABEL = `${TTS_SPEED_MIN}×–${TTS_SPEED_MAX}×`;

/** After a drag ends React Flow writes the final node position, so the clamp must run again. */
const PANEL_SETTLE_TIMEOUTS_MS: readonly number[] = [0, 50, 150];
/** Drag/release gestures that can move the anchored node without a later pointermove. */
const PANEL_DRAG_END_EVENTS: readonly string[] = [
  "pointerup",
  "pointercancel",
  "mouseup",
  "touchend",
  "dragend",
];

/** Screen-space gap kept between the clamped panel and the viewport edges. */
const PANEL_VIEWPORT_MARGIN = 8;
/** The panel never shrinks below this usable height; it may then overlap the node instead. */
const PANEL_MIN_VISIBLE_HEIGHT = 120;

export interface NodeFlowAudioPanelClampInput {
  /** Untruncated content height in screen pixels. */
  naturalHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  /** The anchored node's screen-space bounds. */
  nodeTop: number;
  nodeBottom: number;
  nodeCenterX: number;
  /** Rendered panel width in screen pixels. */
  panelWidth: number;
  /** Screen-space gap between the node and the panel (the CSS gap is scaled with the canvas). */
  nodeGap?: number;
  margin?: number;
}

export interface NodeFlowAudioPanelPlacement {
  side: "above" | "below";
  /** Screen-space cap for the scrollable form, or null when the full form fits. */
  maxHeight: number | null;
  shiftX: number;
  shiftY: number;
  maxWidth: number | null;
}

/**
 * D06 viewport clamp: keep the whole audio form inside the window for any node position, canvas
 * zoom and viewport size. Prefer above the node, flip below when the top half cannot hold the
 * form, and as a last resort cap the form height (internal scroll) instead of leaving the
 * viewport. Pure math so it can be asserted without a layout engine.
 */
export function placeNodeFlowAudioPanel(
  input: NodeFlowAudioPanelClampInput,
): NodeFlowAudioPanelPlacement {
  const margin = input.margin ?? PANEL_VIEWPORT_MARGIN;
  const nodeGap = input.nodeGap ?? PANEL_VIEWPORT_MARGIN;
  const { naturalHeight, viewportWidth, viewportHeight } = input;
  const spaceAbove = input.nodeTop - nodeGap;
  const spaceBelow = viewportHeight - input.nodeBottom - nodeGap;

  let side: "above" | "below";
  if (naturalHeight <= spaceAbove) side = "above";
  else if (naturalHeight <= spaceBelow) side = "below";
  else side = spaceBelow >= spaceAbove ? "below" : "above";

  const available = Math.max(side === "above" ? spaceAbove : spaceBelow, 0);
  const visibleHeight = Math.min(naturalHeight, Math.max(available, PANEL_MIN_VISIBLE_HEIGHT));
  const maxHeight = visibleHeight < naturalHeight ? visibleHeight : null;

  // Vertical shift keeps the panel inside the viewport when the node itself sits at an edge.
  const top =
    side === "above" ? input.nodeTop - nodeGap - visibleHeight : input.nodeBottom + nodeGap;
  let shiftY = 0;
  if (top < margin) shiftY = margin - top;
  else if (top + visibleHeight > viewportHeight - margin) {
    shiftY = viewportHeight - margin - (top + visibleHeight);
  }

  // Horizontal: center on the node, then clamp both edges into the viewport.
  const maxWidth = Math.max(viewportWidth - margin * 2, 0);
  const width = Math.min(input.panelWidth, maxWidth);
  const left = input.nodeCenterX - width / 2;
  let shiftX = 0;
  if (left < margin) shiftX = margin - left;
  else if (left + width > viewportWidth - margin) {
    shiftX = viewportWidth - margin - (left + width);
  }

  return {
    side,
    maxHeight,
    shiftX,
    shiftY,
    maxWidth: input.panelWidth > maxWidth ? maxWidth : null,
  };
}

/**
 * Tracks canvas pan/zoom, node drags, window resizes and form growth while the panel is open and
 * writes the clamp result as CSS custom properties. Writing to the DOM (instead of React state)
 * keeps the follow-up layout pass free of re-renders.
 */
function useAudioPanelViewportClamp(panelRef: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    let frame = 0;
    const timers = new Set<number>();

    const clamp = () => {
      const rect = panel.getBoundingClientRect();
      const node = panel.parentElement;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      if (!node || rect.width <= 0 || viewportWidth <= 0 || viewportHeight <= 0) return;
      const nodeRect = node.getBoundingClientRect();
      const scale = panel.offsetWidth > 0 ? rect.width / panel.offsetWidth : 1;
      const naturalHeight = panel.scrollHeight * scale;
      const placement = placeNodeFlowAudioPanel({
        naturalHeight,
        viewportWidth,
        viewportHeight,
        nodeTop: nodeRect.top,
        nodeBottom: nodeRect.bottom,
        nodeCenterX: nodeRect.left + nodeRect.width / 2,
        panelWidth: rect.width,
        nodeGap: PANEL_VIEWPORT_MARGIN * scale,
      });
      const toLocal = (value: number) => `${Math.round((value / scale) * 100) / 100}px`;
      panel.dataset.side = placement.side;
      panel.style.setProperty("--nf-audio-panel-shift-x", toLocal(placement.shiftX));
      panel.style.setProperty("--nf-audio-panel-shift-y", toLocal(placement.shiftY));
      if (placement.maxHeight === null) panel.style.removeProperty("--nf-audio-panel-max-height");
      else panel.style.setProperty("--nf-audio-panel-max-height", toLocal(placement.maxHeight));
      panel.style.maxWidth = placement.maxWidth === null ? "" : toLocal(placement.maxWidth);
    };

    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        clamp();
      });
    };

    /** Re-run the clamp after a gesture ends: React flow applies the final node transform in a
     *  later frame, so a single rAF can still read the pre-release geometry. */
    const scheduleSettled = () => {
      schedule();
      window.requestAnimationFrame(() => schedule());
      for (const delay of PANEL_SETTLE_TIMEOUTS_MS) {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          schedule();
        }, delay);
        timers.add(timer);
      }
    };

    clamp();
    window.addEventListener("resize", schedule);
    window.addEventListener("wheel", schedule, { capture: true, passive: true });
    window.addEventListener("pointermove", schedule, { capture: true, passive: true });
    window.addEventListener("input", schedule, { capture: true });
    for (const eventName of PANEL_DRAG_END_EVENTS) {
      window.addEventListener(eventName, scheduleSettled, { capture: true, passive: true });
    }
    const resizeObserver =
      typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    resizeObserver?.observe(panel);
    // The node wrapper's transform is the final geometry source after a drag release.
    const nodeWrapper = panel.closest(".react-flow__node");
    const geometryObserver =
      typeof MutationObserver === "function" && nodeWrapper ? new MutationObserver(schedule) : null;
    if (nodeWrapper) geometryObserver?.observe(nodeWrapper, { attributes: true });
    return () => {
      window.removeEventListener("resize", schedule);
      window.removeEventListener("wheel", schedule, { capture: true });
      window.removeEventListener("pointermove", schedule, { capture: true });
      window.removeEventListener("input", schedule, { capture: true });
      for (const eventName of PANEL_DRAG_END_EVENTS) {
        window.removeEventListener(eventName, scheduleSettled, { capture: true });
      }
      resizeObserver?.disconnect();
      geometryObserver?.disconnect();
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [panelRef]);
}

/**
 * D06 audio node panel: TTS script/voice/speed/subtitles form plus upload and regenerate states.
 * Generation itself is injected — the panel never calls the TTS API or the asset pipeline.
 */
export function NodeFlowAudioNodePanel({
  node,
  upstreamText = "",
  locked = false,
  generating: localGenerating = false,
  error,
  voices,
  models,
  onGenerate,
  onUpload,
  onClose,
}: NodeFlowAudioNodePanelProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useOptionalNodeFlowUI();
  const generating = localGenerating || Boolean(ui?.isNodeSubmitting?.(node.id));
  usePricingTariffVersion();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useAudioPanelViewportClamp(panelRef);
  const modelOptions = useMemo<NodeFlowTtsModel[]>(
    () => models ?? listNodeFlowTtsModels(),
    [models],
  );
  const [model, setModel] = useState<TtsModelId>(modelOptions[0]?.id ?? "kokoro");
  const pending = ui?.getRunningAudioClip?.(node.id);
  const [choice, setMode] = useState<"voice" | "music" | "effect">("voice");
  const mode = pending?.model ?? choice;
  const [lengths, setDuration] = useState({ music: 30, effect: 5 });
  const duration = pending ? { ...lengths, [pending.model]: pending.durationSeconds } : lengths;
  const [instrumentalChoice, setInstrumental] = useState(true);
  const instrumental = pending?.model === "music" ? pending.instrumental : instrumentalChoice;
  const spec = mode === "voice" ? null : AUDIO_CLIP_MODELS[mode];
  const textLimit = spec?.maxText ?? nodeFlowTtsTextLimit(model);
  const supportsSpeed = nodeFlowTtsSupportsSpeed(model);
  const voiceOptions = useMemo<NodeFlowTtsVoice[]>(
    () => voices ?? listNodeFlowTtsVoices(model),
    [voices, model],
  );
  const [drafts, setDrafts] = useState({ voice: "", music: "", effect: "" });
  const text = pending?.text ?? drafts[mode];
  const [voiceId, setVoiceId] = useState<string>(
    voiceOptions[0]?.id ?? defaultNodeFlowTtsVoiceId(model),
  );
  const [speed, setSpeed] = useState(1);
  const [withSubtitles, setWithSubtitles] = useState(false);
  const trimmed = text.trim() || upstreamText.trim();
  const charCount = trimmed.length;
  const tooLong = charCount > textLimit;
  const hasMedia = Boolean(node.media?.url);
  const quoteMicroUsd =
    tooLong || env.VITE_SELF_HOST_MODE
      ? null
      : mode === "voice"
        ? quoteNodeFlowTtsMicroUsd(model, charCount)
        : (pending?.approvedMicroUsd ?? quoteAudioClipMicroUsd(mode, duration[mode]).microUsd);
  const canGenerate =
    !locked &&
    !generating &&
    trimmed.length > 0 &&
    !tooLong &&
    (env.VITE_SELF_HOST_MODE || quoteMicroUsd !== null);

  const generate = () => {
    if (!canGenerate) return;
    if (mode !== "voice") {
      const clip = {
        text: trimmed,
        durationSeconds: duration[mode],
        approvedMicroUsd: quoteMicroUsd ?? 0,
      };
      onGenerate(
        mode === "music" ? { ...clip, model: mode, instrumental } : { ...clip, model: mode },
      );
      return;
    }
    onGenerate({
      ...(quoteMicroUsd !== null && { approvedMicroUsd: quoteMicroUsd }),
      model,
      text: trimmed,
      voiceId,
      speed: clampSpeed(speed),
      withSubtitles,
    });
  };

  return (
    <div
      ref={panelRef}
      className="nf-audio-panel"
      data-audio-node-panel="true"
      data-side="above"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="nf-audio-panel-header">
        <span className="nf-audio-panel-title">
          {hasMedia ? t("audioNode.regenerate") : t("audioNode.title")}
        </span>
        {onClose && (
          <button
            type="button"
            className="nf-audio-panel-close"
            data-audio-panel-close="true"
            aria-label={t("audio.close")}
            disabled={generating}
            onClick={onClose}
          >
            ✕
          </button>
        )}
      </header>
      <div className="nf-audio-modes">
        {(["voice", "music", "effect"] as const).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            data-audio-mode={value}
            disabled={locked || generating}
            onClick={() => setMode(value)}
          >
            {t(`audioNode.mode.${value}`)}
          </button>
        ))}
      </div>
      <label className="nf-audio-panel-field">
        <span className="nf-audio-panel-label">
          {t(spec ? "audioNode.description" : "audioNode.text")}
          <span className="nf-audio-panel-counter" data-audio-tts-count="true">
            {t("audioNode.charCount", { count: charCount, max: textLimit })}
          </span>
        </span>
        <p className="nf-audio-panel-hint" data-audio-cost-hint="true">
          {spec
            ? spec.label
            : t(env.VITE_SELF_HOST_MODE ? "audioNode.selfHostHint" : "audioNode.hint")}
        </p>
        {quoteMicroUsd !== null && (
          <p className="nf-audio-panel-hint" data-audio-cost-estimate="true">
            {t("audioNode.estimatedCost", {
              cost:
                mode === "effect" && quoteMicroUsd % 1000
                  ? `$${(quoteMicroUsd / 1_000_000).toFixed(4)}`
                  : formatCostUsd(quoteMicroUsd),
            })}
          </p>
        )}
        <textarea
          className="nf-audio-panel-textarea"
          data-audio-tts-text="true"
          aria-label={t(spec ? "audioNode.description" : "audioNode.text")}
          maxLength={textLimit}
          value={text}
          placeholder={upstreamText || (spec ? t(`audioNode.${mode}Example`) : "")}
          disabled={locked || generating}
          onChange={(event) => setDrafts({ ...drafts, [mode]: event.target.value })}
        />
      </label>
      {mode === "voice" ? (
        <>
          <div className="nf-audio-panel-row">
            <label className="nf-audio-panel-field">
              <span className="nf-audio-panel-label">{t("audioNode.model")}</span>
              <select
                className="nf-audio-panel-select"
                data-audio-tts-model="true"
                aria-label={t("audioNode.model")}
                value={model}
                disabled={locked || generating}
                onChange={(event) => {
                  const next = modelOptions.find((entry) => entry.id === event.target.value);
                  if (!next) return;
                  setModel(next.id);
                  setVoiceId(defaultNodeFlowTtsVoiceId(next.id));
                }}
              >
                {modelOptions.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="nf-audio-panel-field">
              <span className="nf-audio-panel-label">{t("audioNode.voice")}</span>
              <select
                className="nf-audio-panel-select"
                data-audio-tts-voice="true"
                aria-label={t("audioNode.voice")}
                value={voiceId}
                disabled={locked || generating}
                onChange={(event) => {
                  const next = voiceOptions.find((voice) => voice.id === event.target.value);
                  if (next) setVoiceId(next.id);
                }}
              >
                {voiceOptions.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>
            </label>
            {supportsSpeed ? (
              <label className="nf-audio-panel-field">
                <span className="nf-audio-panel-label">
                  {t("audioNode.speed")} · {clampSpeed(speed).toFixed(1)}×
                </span>
                <input
                  type="range"
                  className="nf-audio-panel-range"
                  data-audio-tts-speed="true"
                  aria-label={t("audioNode.speed")}
                  aria-valuetext={`${clampSpeed(speed).toFixed(1)}×`}
                  title={SPEED_RANGE_LABEL}
                  min={TTS_SPEED_MIN}
                  max={TTS_SPEED_MAX}
                  step={0.1}
                  value={speed}
                  disabled={locked || generating}
                  onChange={(event) => setSpeed(clampSpeed(Number(event.target.value)))}
                />
              </label>
            ) : null}
          </div>
          <label className="nf-audio-panel-check">
            <input
              type="checkbox"
              data-audio-subtitles="true"
              checked={withSubtitles}
              disabled={locked || generating}
              onChange={(event) => setWithSubtitles(event.target.checked)}
            />
            {t("audioNode.subtitles")}
          </label>
        </>
      ) : (
        <div className="nf-audio-panel-row">
          <label className="nf-audio-panel-field">
            <span className="nf-audio-panel-label">
              {t("audioNode.length")} <output>{duration[mode]}s</output>
            </span>
            <input
              type="range"
              className="nf-audio-panel-range"
              aria-label={t("audioNode.length")}
              min={spec?.minSeconds}
              max={spec?.maxSeconds}
              value={duration[mode]}
              disabled={locked || generating}
              onChange={(event) => setDuration({ ...duration, [mode]: event.target.valueAsNumber })}
            />
          </label>
          {mode === "music" && (
            <label className="nf-audio-panel-check">
              <input
                type="checkbox"
                checked={instrumental}
                disabled={locked || generating}
                onChange={(event) => setInstrumental(event.target.checked)}
              />
              {t("audioNode.instrumental")}
            </label>
          )}
        </div>
      )}
      <div className="nf-audio-panel-actions">
        <button
          type="button"
          className="nf-audio-panel-generate"
          data-audio-tts-generate="true"
          disabled={!canGenerate}
          onClick={generate}
        >
          {generating ? t("audioNode.generating") : t("audioNode.generate")}
        </button>
        <button
          type="button"
          className="nf-audio-panel-upload"
          data-audio-upload="true"
          disabled={locked || generating}
          onClick={onUpload}
        >
          <UploadSimpleIcon aria-hidden /> {t("audioNode.upload")}
        </button>
      </div>
      {generating && (
        <p className="nf-audio-panel-hint" data-audio-generating="true">
          {t("audioNode.generating")}
        </p>
      )}
      {error && (
        <p className="nf-audio-panel-error" role="alert" data-audio-error="true">
          {error}
        </p>
      )}
    </div>
  );
}

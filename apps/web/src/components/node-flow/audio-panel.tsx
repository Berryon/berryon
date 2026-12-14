import { type NodeFlowDocument, TTS_SPEED_MAX, TTS_SPEED_MIN, type TtsModelId } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { env } from "@/env";
import { api, unwrap } from "@/lib/api";
import { useCostLabel } from "@/lib/billing-display";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelineShotPlan,
  setNodeFlowTimelineAudio,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import {
  defaultNodeFlowTtsVoiceId,
  generateNodeFlowVoiceover,
  listNodeFlowTtsModels,
  listNodeFlowTtsVoices,
  type NodeFlowTtsAttempt,
  nextNodeFlowTtsAttempt,
  nodeFlowTtsSupportsSpeed,
  nodeFlowTtsTextLimit,
  quoteNodeFlowTtsMicroUsd,
} from "@/lib/node-flow-tts";
import {
  classifyNodeFlowTtsError,
  describeNodeFlowTtsFailure,
  openNodeFlowTtsPurchase,
  shouldResetNodeFlowTtsAttempt,
} from "@/lib/node-flow-tts-error";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { FlowIcon } from "./flow-icons";
import "./audio-panel.css";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

const TRACK_LABEL_KEYS: Record<string, string> = {
  none: "timeline.musicNone",
  "rain-ambient": "timeline.musicRain",
  "soft-pulse": "timeline.musicSoftPulse",
  "night-air": "timeline.musicNightAir",
};

const SPEED_RANGE_LABEL = `${TTS_SPEED_MIN}×–${TTS_SPEED_MAX}×`;

/** Keep the numeric input inside the provider-supported range (invalid values fall back to 1). */
function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(TTS_SPEED_MAX, Math.max(TTS_SPEED_MIN, value));
}

/** Stored audio asset row shown in the panel's library section. */
export interface AudioAssetOption {
  id: string;
  title: string;
  url: string;
  duration: number | null;
  createdAt?: string;
}

/** Map the assets list payload into library rows (only rows with a playable R2 URL). */
function audioAssetsFromListResponse(value: unknown): AudioAssetOption[] {
  const items = (value as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const assets: AudioAssetOption[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as {
      id?: unknown;
      title?: unknown;
      r2Url?: unknown;
      duration?: unknown;
      createdAt?: unknown;
    };
    if (typeof item.id !== "string" || !item.id) continue;
    if (typeof item.title !== "string") continue;
    if (typeof item.r2Url !== "string" || !item.r2Url) continue;
    assets.push({
      id: item.id,
      title: item.title,
      url: item.r2Url,
      duration:
        typeof item.duration === "number" && Number.isFinite(item.duration) ? item.duration : null,
      ...(typeof item.createdAt === "string" && { createdAt: item.createdAt }),
    });
  }
  return assets;
}

async function defaultLoadAudioAssets(): Promise<AudioAssetOption[]> {
  return audioAssetsFromListResponse(
    await unwrap(api.api.assets.list.$post({ json: { type: "audio", limit: 50 } } as never)),
  );
}

export interface NodeFlowAudioPanelProps {
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  locked: boolean;
  /** Optional test/embedding injection replacing the real TTS API call. */
  generateVoiceover?: typeof generateNodeFlowVoiceover;
  /** Optional test/embedding injection replacing the stored-audio-assets list. */
  loadAudioAssets?: () => Promise<AudioAssetOption[]>;
  /**
   * Controlled open state. The canvas owns it so the bottom-left panels never stack on top of
   * each other; standalone tests and embeds can leave it uncontrolled.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function defaultNarrationText(shot: NodeFlowTimelineShotPlan): string {
  const narration = shot.narration?.trim() ?? "";
  return narration || shot.dialogue || "";
}

function displayName(url: string, name?: string | null): string {
  if (name) return name;
  const clean = url.split(/[?#]/)[0] ?? url;
  const segment = clean.split("/").filter(Boolean).pop();
  return segment || url;
}

/**
 * P0 TTS panel: a floating trigger plus a bottom-left panel that generates a voiceover for the
 * selected shot (server-side TTS → audio asset) and previews the film's current audio source
 * (shot voiceover → custom music → built-in track).
 *
 * The generated voiceover is stored on the timeline shot through the injected editor commit, so it
 * participates in export, subtitles/ducking and undo exactly like uploaded voiceovers.
 */
export function NodeFlowAudioPanel({
  document,
  editor,
  locked,
  generateVoiceover,
  loadAudioAssets,
  open: openProp,
  onOpenChange,
}: NodeFlowAudioPanelProps) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [model, setModel] = useState<TtsModelId>("kokoro");
  const [voiceId, setVoiceId] = useState(defaultNodeFlowTtsVoiceId("kokoro"));
  const [speed, setSpeed] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assets, setAssets] = useState<AudioAssetOption[] | null>(null);
  const [assetsFailed, setAssetsFailed] = useState(false);
  const [assetStatus, setAssetStatus] = useState<string | null>(null);
  const [assetPreview, setAssetPreview] = useState<AudioAssetOption | null>(null);
  const editorRef = useRef(editor);
  const documentRef = useRef(document);
  const generateRef = useRef<typeof generateNodeFlowVoiceover>(
    generateVoiceover ?? generateNodeFlowVoiceover,
  );
  const pendingRef = useRef(false);
  const attemptRef = useRef<NodeFlowTtsAttempt | null>(null);
  const loadAudioAssetsRef = useRef<() => Promise<AudioAssetOption[]>>(
    loadAudioAssets ?? defaultLoadAudioAssets,
  );
  editorRef.current = editor;
  documentRef.current = document;
  generateRef.current = generateVoiceover ?? generateNodeFlowVoiceover;
  loadAudioAssetsRef.current = loadAudioAssets ?? defaultLoadAudioAssets;

  const ttsModels = useMemo(() => listNodeFlowTtsModels(), []);
  const voices = useMemo(() => listNodeFlowTtsVoices(model), [model]);
  const textLimit = nodeFlowTtsTextLimit(model);
  const supportsSpeed = nodeFlowTtsSupportsSpeed(model);
  const plan = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const shots = plan.shots;
  const selectedShot = selectedId
    ? (shots.find((shot) => shot.nodeId === selectedId) ?? null)
    : null;
  const previewSource = useMemo(() => {
    if (selectedShot?.voiceoverUrl)
      return {
        url: selectedShot.voiceoverUrl,
        label: displayName(selectedShot.voiceoverUrl, selectedShot.voiceoverName),
      };
    if (plan.audio.musicUrl)
      return {
        url: plan.audio.musicUrl,
        label: displayName(plan.audio.musicUrl, plan.audio.musicName),
      };
    const track = plan.audio.musicTrack;
    if (track !== "none")
      return { url: `/audio/${track}.mp3`, label: t(TRACK_LABEL_KEYS[track] ?? "audio.title") };
    return null;
  }, [plan.audio, selectedShot, t]);

  // Opening the panel (or switching shots) refills the textarea from narration → dialogue.
  useEffect(() => {
    if (!open) return;
    const current = buildNodeFlowTimeline(documentRef.current).shots;
    const target = selectedId ? current.find((shot) => shot.nodeId === selectedId) : current[0];
    if (!target) return;
    if (!selectedId) setSelectedId(target.nodeId);
    setText(defaultNarrationText(target));
    setStatus(null);
    setError(null);
  }, [open, selectedId]);

  const trimmedText = text.trim();
  const textTooLong = trimmedText.length > textLimit;
  const quoteMicroUsd =
    !env.VITE_SELF_HOST_MODE && !textTooLong
      ? quoteNodeFlowTtsMicroUsd(model, trimmedText.length)
      : null;
  const canGenerate =
    !locked && !generating && Boolean(selectedShot) && trimmedText.length > 0 && !textTooLong;

  const selectShot = (nodeId: string) => {
    if (locked) return;
    setSelectedId((current) => (current === nodeId ? current : nodeId));
  };

  // Closing the panel abandons an unfinished attempt: the next open starts a fresh request key.
  useEffect(() => {
    if (!open) attemptRef.current = null;
  }, [open]);

  const generate = async () => {
    if (!canGenerate || !selectedShot || pendingRef.current) return;
    pendingRef.current = true;
    setGenerating(true);
    setStatus(null);
    setError(null);
    const input = { model, text: trimmedText, voiceId, speed: clampSpeed(speed) };
    // One generate action owns one idempotency key; a failed retry reuses it unchanged.
    const attempt = nextNodeFlowTtsAttempt(attemptRef.current, input);
    attemptRef.current = attempt;
    try {
      const asset = await generateRef.current(input, attempt.requestKey);
      // The request reached the server: a later generate is a new logical attempt.
      attemptRef.current = null;
      editorRef.current.commit((current) =>
        updateNodeFlowTimelineShot(current, selectedShot.nodeId, {
          voiceoverUrl: asset.url,
          voiceoverName: asset.title,
        }),
      );
      setStatus(t("audio.generated"));
    } catch (caught) {
      if (shouldResetNodeFlowTtsAttempt(caught)) {
        attemptRef.current = null;
      }
      setError(describeNodeFlowTtsFailure(caught, t, "audio", t("audio.error")));
      if (classifyNodeFlowTtsError(caught).kind === "insufficientBalance") {
        void openNodeFlowTtsPurchase();
      }
    } finally {
      pendingRef.current = false;
      setGenerating(false);
    }
  };

  const clearVoice = () => {
    if (locked || !selectedShot?.voiceoverUrl) return;
    editorRef.current.commit((current) =>
      updateNodeFlowTimelineShot(current, selectedShot.nodeId, {
        voiceoverUrl: null,
        voiceoverName: null,
      }),
    );
  };

  const refreshAssets = async () => {
    setAssets(null);
    setAssetsFailed(false);
    setAssetStatus(null);
    try {
      setAssets(await loadAudioAssetsRef.current());
    } catch {
      setAssets([]);
      setAssetsFailed(true);
    }
  };

  // The library loads once per panel opening; the refresh button re-runs the loader.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setAssets(null);
    setAssetsFailed(false);
    void loadAudioAssetsRef
      .current()
      .then((list) => {
        if (alive) setAssets(list);
      })
      .catch(() => {
        if (!alive) return;
        setAssets([]);
        setAssetsFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const applyAssetAsVoice = (asset: AudioAssetOption) => {
    const targetNodeId = selectedShot?.nodeId ?? shots[0]?.nodeId;
    if (locked || !targetNodeId || !asset.url) return;
    editorRef.current.commit((current) =>
      updateNodeFlowTimelineShot(current, targetNodeId, {
        voiceoverUrl: asset.url,
        voiceoverName: asset.title,
      }),
    );
    setAssetStatus(t("audio.assetUsedAsVoice", { title: asset.title }));
  };

  const applyAssetAsMusic = (asset: AudioAssetOption) => {
    if (locked || !asset.url) return;
    editorRef.current.commit((current) =>
      setNodeFlowTimelineAudio(current, { musicUrl: asset.url, musicName: asset.title }),
    );
    setAssetStatus(t("audio.assetUsedAsMusic", { title: asset.title }));
  };

  const assetDurationLabel = (asset: AudioAssetOption) =>
    asset.duration === null ? "—" : `${asset.duration.toFixed(1)}s`;

  return (
    <>
      <button
        type="button"
        className="nf-audio-trigger nodrag nopan nowheel"
        data-audio-trigger="true"
        aria-label={t("audio.open")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FlowIcon name="voice-input" />
        <span>{t("audio.title")}</span>
      </button>
      {open && (
        <aside
          className="nf-audio nodrag nopan nowheel"
          data-audio-panel="true"
          aria-label={t("audio.title")}
        >
          <header className="nf-audio-header">
            <span className="nf-audio-title">{t("audio.title")}</span>
            <button
              type="button"
              className="nf-audio-close"
              data-audio-close="true"
              aria-label={t("audio.close")}
              title={t("audio.close")}
              onClick={() => setOpen(false)}
            >
              <FlowIcon name="shortcut-close" />
            </button>
          </header>
          <div className="nf-audio-body">
            <section className="nf-audio-section">
              <h3 className="nf-audio-heading">{t("audio.shotsTitle")}</h3>
              {shots.length === 0 ? (
                <p className="nf-audio-hint">{t("audio.noShots")}</p>
              ) : (
                <div className="nf-audio-shots">
                  {shots.map((shot, index) => (
                    <button
                      key={shot.nodeId}
                      type="button"
                      className="nf-audio-shot"
                      data-audio-shot="true"
                      data-audio-shot-selected={
                        selectedShot?.nodeId === shot.nodeId ? "true" : undefined
                      }
                      aria-pressed={selectedShot?.nodeId === shot.nodeId}
                      onClick={() => selectShot(shot.nodeId)}
                    >
                      <span className="nf-audio-shot-number">{index + 1}</span>
                      <span className="nf-audio-shot-title">{shot.title || t("media.video")}</span>
                      <span className="nf-audio-shot-voice">
                        {shot.voiceoverUrl
                          ? displayName(shot.voiceoverUrl, shot.voiceoverName)
                          : t("audio.noVoice")}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section className="nf-audio-section">
              <label className="nf-audio-field">
                <span className="nf-audio-field-label">{t("audio.textLabel")}</span>
                <textarea
                  className="nf-audio-textarea"
                  data-audio-text="true"
                  aria-label={t("audio.textLabel")}
                  maxLength={textLimit}
                  value={text}
                  disabled={locked}
                  onChange={(event) => setText(event.target.value)}
                />
              </label>
              <div className="nf-audio-row">
                <label className="nf-audio-field">
                  <span className="nf-audio-field-label">{t("audio.modelLabel")}</span>
                  <select
                    className="nf-audio-select"
                    data-audio-model="true"
                    aria-label={t("audio.modelLabel")}
                    value={model}
                    disabled={locked || generating}
                    onChange={(event) => {
                      const next = ttsModels.find((entry) => entry.id === event.target.value);
                      if (!next) return;
                      setModel(next.id);
                      setVoiceId(defaultNodeFlowTtsVoiceId(next.id));
                    }}
                  >
                    {ttsModels.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="nf-audio-field">
                  <span className="nf-audio-field-label">{t("audio.voiceLabel")}</span>
                  <select
                    className="nf-audio-select"
                    data-audio-voice="true"
                    aria-label={t("audio.voiceLabel")}
                    value={voiceId}
                    disabled={locked || generating}
                    onChange={(event) => {
                      const next = voices.find((voice) => voice.id === event.target.value);
                      if (next) setVoiceId(next.id);
                    }}
                  >
                    {voices.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </select>
                </label>
                {supportsSpeed ? (
                  <label className="nf-audio-field">
                    <span className="nf-audio-field-label">{t("audio.speedLabel")}</span>
                    <input
                      type="number"
                      className="nf-audio-speed"
                      data-audio-speed="true"
                      aria-label={t("audio.speedLabel")}
                      min={TTS_SPEED_MIN}
                      max={TTS_SPEED_MAX}
                      step={0.1}
                      title={SPEED_RANGE_LABEL}
                      value={speed}
                      disabled={locked || generating}
                      onChange={(event) => {
                        setSpeed(clampSpeed(Number(event.target.value)));
                      }}
                    />
                  </label>
                ) : null}
              </div>
              <button
                type="button"
                className="nf-audio-generate"
                data-audio-generate="true"
                disabled={!canGenerate || textTooLong}
                onClick={() => void generate()}
              >
                {generating ? t("audio.generating") : t("audio.generate")}
              </button>
              {generating && (
                <p className="nf-audio-hint" data-audio-generating="true">
                  {t("audio.generating")}
                </p>
              )}
              {status && (
                <p className="nf-audio-status" data-audio-status="true">
                  {status}
                </p>
              )}
              {error && (
                <p className="nf-audio-error" role="alert" data-audio-error="true">
                  {error}
                </p>
              )}
              <p className="nf-audio-hint">{t("audio.hint")}</p>
              {quoteMicroUsd !== null && (
                <p className="nf-audio-hint" data-audio-cost-estimate="true">
                  {t("audio.estimatedCost", { cost: costLabel(quoteMicroUsd) })}
                </p>
              )}
            </section>
            <section className="nf-audio-section">
              <h3 className="nf-audio-heading">{t("audio.previewTitle")}</h3>
              {previewSource ? (
                <div className="nf-audio-preview-row">
                  {/* biome-ignore lint/a11y/useMediaCaption: AI-generated audio has no caption track */}
                  <audio
                    className="nf-audio-preview"
                    data-audio-preview="true"
                    controls
                    src={previewSource.url}
                    aria-label={previewSource.label}
                  />
                  <span className="nf-audio-preview-label" data-audio-preview-label="true">
                    {previewSource.label}
                  </span>
                </div>
              ) : (
                <p className="nf-audio-hint" data-audio-preview-label="true">
                  {t("audio.noVoice")}
                </p>
              )}
              <button
                type="button"
                className="nf-audio-clear"
                data-audio-clear-voice="true"
                disabled={locked || !selectedShot?.voiceoverUrl}
                onClick={clearVoice}
              >
                {t("audio.clearVoice")}
              </button>
            </section>
            <section className="nf-audio-section">
              <div className="nf-audio-library-head">
                <h3 className="nf-audio-heading">{t("audio.libraryTitle")}</h3>
                <button
                  type="button"
                  className="nf-audio-library-refresh"
                  data-audio-library-refresh="true"
                  disabled={locked}
                  aria-label={t("audio.libraryRefresh")}
                  title={t("audio.libraryRefresh")}
                  onClick={() => void refreshAssets()}
                >
                  ↻
                </button>
              </div>
              {assets === null && (
                <p className="nf-audio-hint" data-audio-library-loading="true">
                  {t("audio.libraryLoading")}
                </p>
              )}
              {assetsFailed && (
                <p className="nf-audio-error" role="alert" data-audio-library-error="true">
                  {t("audio.libraryError")}
                </p>
              )}
              {assets && !assetsFailed && assets.length === 0 && (
                <p className="nf-audio-hint" data-audio-library-empty="true">
                  {t("audio.libraryEmpty")}
                </p>
              )}
              {assets && assets.length > 0 && (
                <div className="nf-audio-assets">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="nf-audio-asset"
                      data-audio-asset="true"
                      data-audio-asset-id={asset.id}
                    >
                      <div className="nf-audio-asset-main">
                        <span className="nf-audio-asset-title">
                          {asset.title || t("audio.libraryTitle")}
                        </span>
                        <span className="nf-audio-asset-meta">{assetDurationLabel(asset)}</span>
                      </div>
                      <div className="nf-audio-asset-actions">
                        <button
                          type="button"
                          className="nf-audio-asset-action"
                          data-audio-asset-play="true"
                          disabled={locked || !asset.url}
                          aria-label={t("audio.libraryPlay")}
                          title={t("audio.libraryPlay")}
                          aria-pressed={assetPreview?.id === asset.id}
                          onClick={() =>
                            setAssetPreview((current) => (current?.id === asset.id ? null : asset))
                          }
                        >
                          ▶
                        </button>
                        <button
                          type="button"
                          className="nf-audio-asset-action"
                          data-audio-asset-use-voice="true"
                          disabled={locked || !asset.url || (!selectedShot && !shots[0])}
                          onClick={() => applyAssetAsVoice(asset)}
                        >
                          {t("audio.useAsVoice")}
                        </button>
                        <button
                          type="button"
                          className="nf-audio-asset-action"
                          data-audio-asset-use-music="true"
                          disabled={locked || !asset.url}
                          onClick={() => applyAssetAsMusic(asset)}
                        >
                          {t("audio.useAsMusic")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {assetPreview && (
                <div className="nf-audio-asset-preview-row">
                  {/* biome-ignore lint/a11y/useMediaCaption: stored audio assets have no caption track */}
                  <audio
                    className="nf-audio-preview"
                    data-audio-asset-preview="true"
                    controls
                    src={assetPreview.url}
                    aria-label={assetPreview.title || t("audio.libraryTitle")}
                  />
                  <span className="nf-audio-preview-label">{assetPreview.title}</span>
                </div>
              )}
              {assetStatus && (
                <p className="nf-audio-status" data-audio-asset-status="true">
                  {assetStatus}
                </p>
              )}
              {assets && assets.length > 0 && !selectedShot && (
                <p className="nf-audio-hint">{t("audio.libraryNeedShot")}</p>
              )}
            </section>
            {locked && (
              <p className="nf-audio-locked" data-audio-locked="true">
                {t("audio.lockedHint")}
              </p>
            )}
          </div>
        </aside>
      )}
    </>
  );
}

import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { NODE_FLOW_MUSIC_TRACKS, type NodeFlowDocument } from "@repo/shared";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  exportNodeFlowTimelineFilm,
  getNodeFlowFilmFileName,
  type NodeFlowFilmExportOptions,
  type NodeFlowFilmExportProgress,
  type NodeFlowFilmExportResult,
} from "@/lib/node-flow-film-export";
import { isNodeFlowFilmQuality, NODE_FLOW_FILM_QUALITIES } from "@/lib/node-flow-film-quality";
import {
  addNodeFlowTimelineShot,
  audioDisplayName,
  buildNodeFlowSrt,
  buildNodeFlowTimeline,
  getNodeFlowTimelineCandidateShots,
  getNodeFlowVoiceoverCandidates,
  moveNodeFlowTimelineShot,
  NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
  type NodeFlowTimelineTransition,
  removeNodeFlowTimelineShot,
  setNodeFlowTimelineAudio,
  setNodeFlowTimelineExportQuality,
  setNodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { FlowIcon } from "./flow-icons";
import { VoiceoverControl } from "./timeline-voiceover";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./timeline.css";

/** Upload target: the film soundtrack or one shot's voiceover. */
export type NodeFlowTimelineAudioUploadTarget =
  | { kind: "music" }
  | { kind: "voiceover"; nodeId: string };

/** Injectable upload sink (the canvas owner wires the real asset uploader). */
export type NodeFlowTimelineAudioUpload = (
  file: File,
  target: NodeFlowTimelineAudioUploadTarget,
) => Promise<{ url: string; name: string }>;

/** Injectable export sink; the default engine exports deterministic MP4 (WebM fallback). */
export type NodeFlowTimelineExport = (
  plan: NodeFlowTimelinePlan,
  onProgress?: (progress: NodeFlowFilmExportProgress) => void,
  options?: NodeFlowFilmExportOptions,
) => Promise<NodeFlowFilmExportResult>;

export interface NodeFlowTimelineProps {
  document: NodeFlowDocument;
  /** Receives the edited document; the canvas owner commits it once (undo step + autosave). */
  onChange: (next: NodeFlowDocument) => boolean | undefined;
  /**
   * Optional owner-side functional commit. When present, async upload completions hand the owner
   * an updater instead of a value snapshot, so the owner reads its freshest document at commit
   * time. Owners that only accept whole documents can omit it; this component then serialises
   * commits and tracks the latest accepted document itself.
   */
  onCommit?: (update: (current: NodeFlowDocument) => NodeFlowDocument) => boolean | undefined;
  /** Optional sink (tests/embedding) replacing the real export engine. */
  onExport?: NodeFlowTimelineExport;
  /** Optional upload sink; without it the upload buttons stay disabled. */
  onUploadAudio?: NodeFlowTimelineAudioUpload;
  /**
   * Controlled open state. The canvas owns it so the bottom-left panels never stack on top of
   * each other; standalone tests and embeds can leave it uncontrolled.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

type TimelineExportState =
  | { kind: "idle" }
  | { kind: "exporting"; progress: NodeFlowFilmExportProgress | null }
  | { kind: "done"; result: NodeFlowFilmExportResult; url: string; fileName: string }
  | { kind: "error" };

const TRANSITIONS: readonly NodeFlowTimelineTransition[] = ["cut", "fade"];
const MEGABYTE = 1024 * 1024;
/** The canvas owner can reject a patch while a paid submission is busy; retry instead of dropping audio. */
const COMMIT_RETRY_DELAYS: readonly number[] = [400, 800, 1200];

function formatSeconds(value: number): string {
  return Number.isFinite(value) ? Math.max(0, value).toFixed(1) : "0.0";
}

function toPercent(value: number): number {
  return Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), 1) * 100) : 0;
}

function fromPercent(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), 100) / 100 : 0;
}

const MUSIC_TRACK_LABEL_KEYS: Record<string, string> = {
  none: "timeline.musicNone",
  "rain-ambient": "timeline.musicRain",
  "soft-pulse": "timeline.musicSoftPulse",
  "night-air": "timeline.musicNightAir",
};

function formatMegabytes(bytes: number): string {
  return Number.isFinite(bytes) ? Math.max(0, bytes / MEGABYTE).toFixed(1) : "0.0";
}

function revokeObjectUrl(url: string | null) {
  if (url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

/** Keep a blob URL alive while its element is displayed; revoke on replacement or unmount. */
function useRevokedObjectUrl(url: string | null) {
  useEffect(
    () => () => {
      revokeObjectUrl(url);
    },
    [url],
  );
}

function triggerAnchorDownload(url: string, fileName: string) {
  if (!url || typeof document === "undefined") return;
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * P0 product timeline: a floating trigger plus a bottom-left panel that orders, trims, soundtracks
 * and exports the film. It is a pure document projection; `onChange` writes back one commit step.
 */
export function NodeFlowTimeline({
  document,
  onChange,
  onCommit,
  onExport,
  onUploadAudio,
  open: openProp,
  onOpenChange,
}: NodeFlowTimelineProps) {
  const { t } = useTranslation("nodeFlow");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };
  const [exportState, setExportState] = useState<TimelineExportState>({ kind: "idle" });
  const panelId = useId();
  const plan = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const candidateShots = useMemo(() => getNodeFlowTimelineCandidateShots(document), [document]);
  const voiceoverAudioNodes = useMemo(() => getNodeFlowVoiceoverCandidates(document), [document]);
  // Persisted on the timeline so the choice survives a reload.
  const exportQuality = plan.exportQuality ?? NODE_FLOW_TIMELINE_DEFAULT_EXPORT_QUALITY;
  const totalSeconds = formatSeconds(plan.totalSeconds);
  const totalText = t("timeline.total", { total: totalSeconds });
  const [srtFile, setSrtFile] = useState<{ url: string; fileName: string } | null>(null);
  const objectUrl = exportState.kind === "done" ? exportState.url : null;
  // Keep both blob URLs alive while their download links are displayed; revoke on replace/unmount.
  useRevokedObjectUrl(objectUrl);
  useRevokedObjectUrl(srtFile?.url ?? null);

  // Async uploads resolve after their await: they must call the commit entry from the LATEST
  // render (the owner's busy/conflict guard changes over time) and patch the freshest document,
  // never the snapshot captured when the upload started.
  const onChangeRef = useRef(onChange);
  const onCommitRef = useRef(onCommit);
  onChangeRef.current = onChange;
  onCommitRef.current = onCommit;

  // Value-only hosts: the owner accepts whole documents, so commits are serialised here and the
  // latest accepted document is tracked locally. The render prop is adopted only while no commit
  // is pending, because a queued commit is always applied on top of what this component accepted.
  const renderedDocumentRef = useRef(document);
  const latestDocumentRef = useRef(document);
  const pendingCommitsRef = useRef(0);
  const commitQueueRef = useRef<Promise<void>>(Promise.resolve());
  if (document !== renderedDocumentRef.current) {
    renderedDocumentRef.current = document;
    if (pendingCommitsRef.current === 0) latestDocumentRef.current = document;
  }

  /** One commit attempt: owner-side updater when available, serialised value fallback otherwise. */
  const attemptTimelineCommit = (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
    const commit = onCommitRef.current;
    if (commit) return commit(update) !== false;
    const next = update(latestDocumentRef.current);
    if (onChangeRef.current(next) === false) return false;
    latestDocumentRef.current = next;
    return true;
  };

  /** Busy/conflict can clear before the retry window ends; retry with backoff. */
  const retryTimelineCommit = async (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
    for (const delay of COMMIT_RETRY_DELAYS) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (attemptTimelineCommit(update)) return true;
    }
    return false;
  };

  /**
   * Serialise async timeline patches so two uploads finishing in the same tick apply one after the
   * other instead of both replacing the same snapshot (music and voiceover must both survive).
   * An idle queue still commits synchronously so clear/rewrite actions land in the same click.
   */
  const applyTimelineUpdate = (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
    const runsImmediately = pendingCommitsRef.current === 0;
    pendingCommitsRef.current += 1;
    let run: Promise<boolean>;
    if (runsImmediately) {
      run = attemptTimelineCommit(update) ? Promise.resolve(true) : retryTimelineCommit(update);
    } else {
      run = commitQueueRef.current.then(() =>
        attemptTimelineCommit(update) ? true : retryTimelineCommit(update),
      );
    }
    commitQueueRef.current = run
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        pendingCommitsRef.current -= 1;
      });
    return run;
  };

  const statusLabel = (status: NodeFlowTimelineShotPlan["status"]) =>
    status === "idle" ? t("storyboard.statusIdle") : t(`status.${status}`);

  const commitTimeline = (update: (current: NodeFlowDocument) => NodeFlowDocument) =>
    attemptTimelineCommit(update);

  const moveShot = (nodeId: string, direction: -1 | 1) =>
    commitTimeline((current) => moveNodeFlowTimelineShot(current, nodeId, direction));

  const addShot = (nodeId: string) => {
    if (!nodeId) return;
    commitTimeline((current) => addNodeFlowTimelineShot(current, nodeId));
  };

  const removeShot = (nodeId: string) =>
    commitTimeline((current) => removeNodeFlowTimelineShot(current, nodeId));

  const changeTransition = (transition: NodeFlowTimelineTransition) => {
    if (plan.transition === transition) return;
    commitTimeline((current) => setNodeFlowTimelineTransition(current, transition));
  };

  const changeTrim = (shot: NodeFlowTimelineShotPlan, field: "start" | "end", raw: string) => {
    if (raw.trim() === "") return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return;
    if (field === "start") {
      if (value >= shot.trimEnd) return;
      commitTimeline((current) =>
        updateNodeFlowTimelineShot(current, shot.nodeId, { trimStart: value }),
      );
      return;
    }
    if (value <= shot.trimStart) return;
    commitTimeline((current) =>
      updateNodeFlowTimelineShot(current, shot.nodeId, { trimEnd: value }),
    );
  };

  const changeNarration = (shot: NodeFlowTimelineShotPlan, raw: string) => {
    // The persisted contract caps narration at 300 characters; never commit an over-limit draft.
    if (raw.length > 300) return;
    commitTimeline((current) =>
      updateNodeFlowTimelineShot(current, shot.nodeId, { narration: raw }),
    );
  };

  const audio = plan.audio;
  const customMusicUrl = audio.musicUrl ?? null;
  const musicEnabled = Boolean(customMusicUrl) || audio.musicTrack !== "none";
  const musicVolumePercent = toPercent(audio.musicVolume);
  const shotVolumePercent = toPercent(audio.shotAudioVolume);

  const changeMusicTrack = (value: string) => {
    const track = NODE_FLOW_MUSIC_TRACKS.find((option) => option === value);
    if (!track) return;
    commitTimeline((current) => setNodeFlowTimelineAudio(current, { musicTrack: track }));
  };

  const changeMusicVolume = (percent: number) =>
    commitTimeline((current) =>
      setNodeFlowTimelineAudio(current, { musicVolume: fromPercent(percent) }),
    );

  const changeShotVolume = (percent: number) =>
    commitTimeline((current) =>
      setNodeFlowTimelineAudio(current, { shotAudioVolume: fromPercent(percent) }),
    );

  const changeDuckMusic = (checked: boolean) =>
    commitTimeline((current) => setNodeFlowTimelineAudio(current, { duckMusic: checked }));

  const musicInputRef = useRef<HTMLInputElement>(null);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicUploadError, setMusicUploadError] = useState(false);

  const clearCustomMusic = () =>
    commitTimeline((current) =>
      setNodeFlowTimelineAudio(current, { musicUrl: null, musicName: null }),
    );

  const uploadMusicFile = async (file: File | undefined) => {
    if (!file || !onUploadAudio) return;
    setMusicUploading(true);
    setMusicUploadError(false);
    try {
      const uploaded = await onUploadAudio(file, { kind: "music" });
      const saved = await applyTimelineUpdate((current) =>
        setNodeFlowTimelineAudio(current, {
          musicUrl: uploaded.url,
          musicName: uploaded.name,
        }),
      );
      if (!saved) setMusicUploadError(true);
    } catch {
      setMusicUploadError(true);
    } finally {
      setMusicUploading(false);
    }
  };

  const hasNarration = plan.shots.some((shot) => (shot.narration ?? "").trim().length > 0);

  const downloadSrt = () => {
    if (!hasNarration) return;
    const fileName = `berryon-film-${totalSeconds}s.srt`;
    const blob = new Blob([buildNodeFlowSrt(plan)], { type: "application/x-subrip;charset=utf-8" });
    const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : "";
    setSrtFile({ url, fileName });
    triggerAnchorDownload(url, fileName);
  };

  const runExport = async () => {
    if (exportState.kind === "exporting" || plan.shots.length === 0) return;
    setExportState({ kind: "exporting", progress: null });
    try {
      const result = await (onExport ?? exportNodeFlowTimelineFilm)(
        plan,
        (progress) => setExportState({ kind: "exporting", progress }),
        { quality: exportQuality },
      );
      const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(result.blob) : "";
      setExportState({
        kind: "done",
        result,
        url,
        fileName: getNodeFlowFilmFileName(plan, result.mimeType),
      });
    } catch {
      setExportState({ kind: "error" });
    }
  };

  const exporting = exportState.kind === "exporting";
  return (
    <>
      <button
        type="button"
        className="nf-timeline-trigger nodrag nopan nowheel"
        data-timeline-trigger="true"
        aria-label={t("timeline.title")}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <FlowIcon name="timeline" />
        <span>{t("timeline.title")}</span>
      </button>
      {open && (
        <aside
          id={panelId}
          ref={nodeFlowWheelGuard}
          className="nf-timeline nodrag nopan nowheel"
          data-timeline-panel="true"
          aria-label={t("timeline.title")}
        >
          <header className="nf-timeline-header">
            <div className="nf-timeline-heading">
              <span className="nf-timeline-title">{t("timeline.title")}</span>
              <span className="nf-timeline-summary" data-timeline-total={totalText}>
                {t("storyboard.summary", {
                  count: plan.shots.length,
                  total: totalSeconds,
                })}
              </span>
            </div>
            <button
              type="button"
              className="nf-timeline-close"
              data-timeline-close="true"
              aria-label={t("close")}
              title={t("close")}
              onClick={() => setOpen(false)}
            >
              <FlowIcon name="shortcut-close" />
            </button>
          </header>
          {plan.shots.length === 0 ? (
            <p className="nf-timeline-empty">{t("timeline.empty")}</p>
          ) : (
            <div className="nf-timeline-list">
              {plan.shots.map((shot, index) => (
                <div
                  key={shot.nodeId}
                  className="nf-timeline-shot"
                  data-timeline-shot-index={index + 1}
                >
                  <span className="nf-timeline-shot-number">{index + 1}</span>
                  <span className="nf-timeline-thumb">
                    {shot.mediaUrl ? (
                      <video
                        className="nf-timeline-thumb-media"
                        src={shot.mediaUrl}
                        muted
                        preload="metadata"
                        playsInline
                        aria-label={shot.title || t("media.video")}
                      />
                    ) : (
                      <FlowIcon className="nf-timeline-thumb-placeholder" name="node-video" />
                    )}
                  </span>
                  <span className="nf-timeline-shot-body">
                    <span className="nf-timeline-shot-head">
                      <span className="nf-timeline-shot-title">
                        {shot.title || t("media.video")}
                      </span>
                      <span className="nf-timeline-status" data-status={shot.status}>
                        {statusLabel(shot.status)}
                      </span>
                    </span>
                    <span className="nf-timeline-shot-trims">
                      <TrimField
                        label={t("timeline.trimStart")}
                        kind="start"
                        value={shot.trimStart}
                        onChange={(raw) => changeTrim(shot, "start", raw)}
                      />
                      <TrimField
                        label={t("timeline.trimEnd")}
                        kind="end"
                        value={shot.trimEnd}
                        onChange={(raw) => changeTrim(shot, "end", raw)}
                      />
                    </span>
                    <span className="nf-timeline-shot-narration">
                      <NarrationField
                        value={shot.narration ?? ""}
                        placeholder={t("timeline.narrationPlaceholder")}
                        onChange={(raw) => changeNarration(shot, raw)}
                      />
                    </span>
                    <span className="nf-timeline-shot-voiceover flex items-center gap-2">
                      <VoiceoverControl
                        shot={shot}
                        uploadAudio={onUploadAudio}
                        apply={applyTimelineUpdate}
                        audioNodes={voiceoverAudioNodes}
                      />
                    </span>
                  </span>
                  <span className="nf-timeline-shot-side">
                    <span className="nf-timeline-shot-duration">
                      {formatSeconds(shot.duration)}s
                    </span>
                    <button
                      type="button"
                      className="nf-timeline-transition-option"
                      data-timeline-remove-shot="true"
                      aria-label={t("timeline.removeShot")}
                      title={t("timeline.removeShot")}
                      disabled={plan.shots.length <= 1}
                      onClick={() => removeShot(shot.nodeId)}
                    >
                      ×
                    </button>
                    <span className="nf-timeline-moves">
                      <button
                        type="button"
                        className="nf-timeline-move"
                        data-timeline-move="up"
                        aria-label={t("subject.moveUp")}
                        title={t("subject.moveUp")}
                        disabled={index === 0}
                        onClick={() => moveShot(shot.nodeId, -1)}
                      >
                        <ArrowUpIcon aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="nf-timeline-move"
                        data-timeline-move="down"
                        aria-label={t("subject.moveDown")}
                        title={t("subject.moveDown")}
                        disabled={index === plan.shots.length - 1}
                        onClick={() => moveShot(shot.nodeId, 1)}
                      >
                        <ArrowDownIcon aria-hidden />
                      </button>
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
          <footer className="nf-timeline-footer">
            {candidateShots.length > 0 && (
              <div className="nf-timeline-footer-row">
                <select
                  className="h-[26px] max-w-full rounded-full border border-border bg-background px-2 text-xs text-foreground"
                  data-timeline-add-shot="true"
                  aria-label={t("timeline.addShot")}
                  value=""
                  onChange={(event) => addShot(event.target.value)}
                >
                  <option value="">{t("timeline.addShot")}</option>
                  {candidateShots.map((candidate) => {
                    const title = candidate.title || t("timeline.untitledVideo");
                    return (
                      <option key={candidate.nodeId} value={candidate.nodeId}>
                        {candidate.hasMedia ? title : t("timeline.addShotNoMedia", { title })}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
            <div className="nf-timeline-footer-row">
              <span className="nf-timeline-transition">
                <span className="nf-timeline-transition-label">{t("timeline.transition")}</span>
                {TRANSITIONS.map((transition) => (
                  <button
                    key={transition}
                    type="button"
                    className="nf-timeline-transition-option"
                    data-timeline-transition={transition}
                    data-active={plan.transition === transition ? "true" : undefined}
                    aria-pressed={plan.transition === transition}
                    onClick={() => changeTransition(transition)}
                  >
                    {t(transition === "cut" ? "timeline.transitionCut" : "timeline.transitionFade")}
                  </button>
                ))}
              </span>
            </div>
            <div className="nf-timeline-audio flex flex-col gap-2">
              <div className="nf-timeline-footer-row">
                <span className="nf-timeline-transition-label">{t("timeline.audioTitle")}</span>
                <span className="nf-timeline-transition">
                  <select
                    className="h-[26px] rounded-full border border-border bg-background px-2 text-xs text-foreground disabled:opacity-50"
                    data-timeline-music="true"
                    aria-label={t("timeline.audioTitle")}
                    value={audio.musicTrack}
                    disabled={Boolean(customMusicUrl)}
                    onChange={(event) => changeMusicTrack(event.target.value)}
                  >
                    {NODE_FLOW_MUSIC_TRACKS.map((track) => (
                      <option key={track} value={track}>
                        {t(MUSIC_TRACK_LABEL_KEYS[track] ?? "timeline.musicNone")}
                      </option>
                    ))}
                  </select>
                  {customMusicUrl ? (
                    <>
                      <span className="nf-timeline-transition-label">
                        {t("timeline.customMusic")}
                      </span>
                      <span className="nf-timeline-shot-duration" data-timeline-music-custom="true">
                        {audioDisplayName(customMusicUrl, audio.musicName ?? null)}
                      </span>
                      <button
                        type="button"
                        className="nf-timeline-transition-option"
                        data-timeline-music-clear="true"
                        onClick={clearCustomMusic}
                      >
                        {t("timeline.removeMusic")}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="nf-timeline-transition-option disabled:opacity-50"
                        data-timeline-music-upload="true"
                        disabled={!onUploadAudio || musicUploading}
                        onClick={() => musicInputRef.current?.click()}
                      >
                        {musicUploading ? t("timeline.uploading") : t("timeline.uploadMusic")}
                      </button>
                      <input
                        ref={musicInputRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        data-timeline-music-upload-input="true"
                        aria-label={t("timeline.uploadMusic")}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          void uploadMusicFile(file);
                        }}
                      />
                    </>
                  )}
                </span>
              </div>
              {musicUploadError && (
                <p
                  className="nf-timeline-error"
                  role="alert"
                  data-timeline-music-upload-error="true"
                >
                  {t("timeline.uploadFailed")}
                </p>
              )}
              <div className="nf-timeline-footer-row">
                <label className="nf-timeline-transition">
                  <span className="nf-timeline-transition-label">{t("timeline.musicVolume")}</span>
                  <input
                    type="range"
                    className="w-24"
                    data-timeline-music-volume="true"
                    min={0}
                    max={100}
                    step={1}
                    value={musicVolumePercent}
                    disabled={!musicEnabled}
                    aria-label={t("timeline.musicVolume")}
                    onChange={(event) => changeMusicVolume(Number(event.target.value))}
                  />
                  <output
                    className="nf-timeline-shot-duration"
                    data-timeline-music-volume-value="true"
                  >
                    {musicVolumePercent}%
                  </output>
                </label>
                <label className="nf-timeline-transition">
                  <input
                    type="checkbox"
                    data-timeline-duck="true"
                    checked={audio.duckMusic}
                    disabled={!musicEnabled}
                    aria-label={t("timeline.duckMusic")}
                    onChange={(event) => changeDuckMusic(event.target.checked)}
                  />
                  <span className="nf-timeline-transition-label">{t("timeline.duckMusic")}</span>
                </label>
              </div>
              <div className="nf-timeline-footer-row">
                <label className="nf-timeline-transition">
                  <span className="nf-timeline-transition-label">{t("timeline.shotVolume")}</span>
                  <input
                    type="range"
                    className="w-24"
                    data-timeline-shot-volume="true"
                    min={0}
                    max={100}
                    step={1}
                    value={shotVolumePercent}
                    aria-label={t("timeline.shotVolume")}
                    onChange={(event) => changeShotVolume(Number(event.target.value))}
                  />
                  <output
                    className="nf-timeline-shot-duration"
                    data-timeline-shot-volume-value="true"
                  >
                    {shotVolumePercent}%
                  </output>
                </label>
              </div>
            </div>
            <div className="nf-timeline-export">
              <button
                type="button"
                className="nf-timeline-transition-option disabled:opacity-50"
                data-timeline-srt="true"
                disabled={!hasNarration}
                onClick={downloadSrt}
              >
                {t("timeline.exportSrt")}
              </button>
              {srtFile && (
                <a
                  className="nf-timeline-download"
                  data-timeline-srt-link="true"
                  href={srtFile.url}
                  download={srtFile.fileName}
                >
                  {t("timeline.download")}
                </a>
              )}

              <select
                className="h-[26px] rounded-full border border-border bg-background px-2 text-xs text-foreground disabled:opacity-50"
                data-timeline-quality="true"
                aria-label={t("timeline.quality")}
                title={t("timeline.qualityHint")}
                value={exportQuality}
                disabled={exporting}
                onChange={(event) => {
                  const quality = event.target.value;
                  if (isNodeFlowFilmQuality(quality) && quality !== exportQuality)
                    commitTimeline((current) => setNodeFlowTimelineExportQuality(current, quality));
                }}
              >
                {NODE_FLOW_FILM_QUALITIES.map((quality) => (
                  <option key={quality} value={quality}>
                    {t(`timeline.quality${quality}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="nf-timeline-export-button"
                data-timeline-export="true"
                disabled={exporting || plan.shots.length === 0}
                onClick={() => void runExport()}
              >
                {exporting ? t("timeline.exporting") : t("timeline.export")}
              </button>
              {exportState.kind === "exporting" && exportState.progress && (
                <div
                  className="nf-timeline-progress"
                  role="progressbar"
                  data-timeline-progress="true"
                  aria-valuemin={0}
                  aria-valuemax={Number(formatSeconds(exportState.progress.totalSeconds))}
                  aria-valuenow={Number(formatSeconds(exportState.progress.completedSeconds))}
                >
                  {t("timeline.progress", {
                    completed: formatSeconds(exportState.progress.completedSeconds),
                    total: formatSeconds(exportState.progress.totalSeconds),
                  })}
                </div>
              )}
              {exportState.kind === "done" && (
                <div className="nf-timeline-result" data-timeline-result="true">
                  <span>
                    {t("timeline.result", {
                      duration: t("timeline.total", {
                        total: formatSeconds(exportState.result.durationSeconds),
                      }),
                      size: formatMegabytes(exportState.result.blob.size),
                      width: exportState.result.width,
                      height: exportState.result.height,
                    })}
                  </span>
                  <a
                    className="nf-timeline-download"
                    href={exportState.url}
                    download={exportState.fileName}
                  >
                    {t("timeline.download")}
                  </a>
                </div>
              )}
              {exportState.kind === "error" && (
                <p className="nf-timeline-error" role="alert" data-timeline-error="true">
                  {t("timeline.exportFailed")}
                </p>
              )}
            </div>
            <p className="nf-timeline-hint">{t("timeline.saveHint")}</p>
          </footer>
        </aside>
      )}
    </>
  );
}

/** Max narration length is part of the persisted timeline contract. */
const MAX_NARRATION_LENGTH = 300;

/** Per-shot narration input; every change under the length cap is committed. */
function NarrationField({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (raw: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  return (
    <input
      type="text"
      className="w-full min-w-0 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground"
      maxLength={MAX_NARRATION_LENGTH}
      value={draft}
      placeholder={placeholder}
      aria-label={placeholder}
      data-timeline-narration="true"
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setDraft(value);
      }}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}

/** Decimal trim input with a local draft so partial decimals commit on blur. */
function TrimField({
  label,
  kind,
  value,
  onChange,
}: {
  label: string;
  kind: "start" | "end";
  value: number;
  onChange: (raw: string) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);
  return (
    <label className="nf-timeline-trim">
      <span className="nf-timeline-trim-label">{label}</span>
      <input
        className="nf-timeline-trim-input"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.1}
        value={draft}
        aria-label={label}
        data-timeline-trim-start={kind === "start" ? "true" : undefined}
        data-timeline-trim-end={kind === "end" ? "true" : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setDraft(String(value));
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

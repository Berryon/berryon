import type { NodeFlowDocument } from "@repo/shared";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "@/lib/ime-keyboard";
import { isNodeFlowFilmQuality, NODE_FLOW_FILM_QUALITIES } from "@/lib/node-flow-film-quality";
import {
  addNodeFlowPlaylistClips,
  buildNodeFlowPlaylistPlan,
  getNodeFlowPlaylistClips,
  getNodeFlowPlaylistOriginalMedia,
  getNodeFlowPlaylistRows,
  getNodeFlowPlaylistSummary,
  moveNodeFlowPlaylistClip,
  removeNodeFlowPlaylistClip,
  removeNodeFlowPlaylistMissingClips,
  replaceNodeFlowPlaylistClip,
  setNodeFlowPlaylistClipTrim,
  setNodeFlowPlaylistExportQuality,
  splitNodeFlowPlaylistClip,
} from "@/lib/node-flow-playlist";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { FlowIcon } from "./flow-icons";
import "./playlist.css";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export type NodeFlowPlaylistExportMode = "download" | "canvas";

export interface NodeFlowPlaylistEditorProps {
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  playlistId: string;
  onClose: () => void;
  /** Starts the real playlist export; the host owns progress/success UI. */
  onExport?: (plan: NodeFlowTimelinePlan, mode: NodeFlowPlaylistExportMode) => void | Promise<void>;
  /** Focus/select the source node on the canvas. */
  onLocate?: (nodeId: string) => void;
  /** Downloads the unique original clip media (host owns zip/file creation). */
  onDownloadOriginals?: (
    clips: ReturnType<typeof getNodeFlowPlaylistOriginalMedia>,
  ) => void | Promise<void>;
  locked?: boolean;
}

function formatSeconds(value: number): string {
  return Number.isFinite(value) ? Math.max(0, value).toFixed(2) : "0.00";
}

const dialogSelector = 'dialog, [role="dialog"], [role="alertdialog"]';

/** Trim input keeping a local draft so decimal typing is not clobbered by the commit round-trip. */
function TrimInput({
  kind,
  label,
  value,
  disabled,
  onCommit,
}: {
  kind: "start" | "end";
  label: string;
  value: number;
  disabled: boolean;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);
  return (
    <label className="nf-playlist-trim">
      <span className="nf-playlist-trim-label">{label}</span>
      <input
        type="number"
        className="nf-playlist-trim-input"
        data-playlist-clip-trim-start={kind === "start" ? "true" : undefined}
        data-playlist-clip-trim-end={kind === "end" ? "true" : undefined}
        aria-label={label}
        min={0}
        step={0.1}
        value={draft}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setDraft(String(value));
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const next = Number(raw);
          if (raw.trim() === "" || !Number.isFinite(next)) return;
          onCommit(next);
        }}
      />
    </label>
  );
}

/**
 * P0 playlist editor: reorder/trim/remove the playlist clips, preview them
 * sequentially with the trim windows, split at the playhead and hand the export plan to the host.
 *
 * All document mutations go through the injected editor commit, so undo/autosave stay unified.
 */
export function NodeFlowPlaylistEditor({
  document,
  editor,
  playlistId,
  onClose,
  onExport,
  onLocate,
  onDownloadOriginals,
  locked = false,
}: NodeFlowPlaylistEditorProps) {
  const { t } = useTranslation("nodeFlow");
  const panelRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(true);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [editStatus, setEditStatus] = useState<string | null>(null);
  const [downloadingOriginals, setDownloadingOriginals] = useState(false);
  const clips = useMemo(
    () => getNodeFlowPlaylistClips(document, playlistId),
    [document, playlistId],
  );
  const summary = useMemo(
    () => getNodeFlowPlaylistSummary(document, playlistId),
    [document, playlistId],
  );
  // Rows keep dangling clips visible so the user can remove them; `clips` stays the playable view.
  const rows = useMemo(() => getNodeFlowPlaylistRows(document, playlistId), [document, playlistId]);
  const missingRows = rows.filter((row) => row.missing);
  // `activeIndex` is the ORIGINAL playlist clip index, not the position in the filtered `clips`
  // array: dangling clips are skipped by getNodeFlowPlaylistClips, so array positions shift.
  const activeClip = clips.find((clip) => clip.index === activeIndex) ?? null;
  const plan = useMemo(
    () => buildNodeFlowPlaylistPlan(document, playlistId),
    [document, playlistId],
  );
  const clipByIndex = useMemo(() => new Map(clips.map((clip) => [clip.index, clip])), [clips]);
  const selectedVideoIds = useMemo(() => {
    const selected = new Set(editor.selectedIds);
    return document.nodes
      .filter((node) => node.type === "video" && selected.has(node.id) && Boolean(node.media?.url))
      .map((node) => node.id);
  }, [document, editor.selectedIds]);
  const addableClipIds = useMemo(() => {
    const existing = new Set(clips.map((clip) => clip.nodeId));
    return selectedVideoIds.filter((nodeId) => !existing.has(nodeId));
  }, [clips, selectedVideoIds]);
  const originals = useMemo(
    () => getNodeFlowPlaylistOriginalMedia(document, playlistId),
    [document, playlistId],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Opening another playlist reuses the mounted panel.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const { activeElement, body } = panel.ownerDocument;
    // Creating a playlist removes its selection toolbar, leaving focus on the body.
    if (
      activeElement === body ||
      (activeElement?.matches("[data-playlist-open]") && !activeElement.closest(dialogSelector))
    ) {
      panel.focus({ preventScroll: true });
    }
  }, [playlistId]);

  useEffect(() => {
    if (clips.some((clip) => clip.index === activeIndex)) return;
    setActiveIndex(clips[0]?.index ?? 0);
  }, [activeIndex, clips]);

  // Panning and autosave rebuild the clip objects. Only seek for a different clip or trim.
  const trimStart = activeClip?.trimStart;
  const sourceUrl = activeClip?.url;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Same-source clips and playlist switches also reset the playhead.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || trimStart === undefined) return;
    try {
      video.currentTime = trimStart;
    } catch {
      // Some browsers reject seeks before metadata; the next user play will position it.
    }
    setCurrentTime(trimStart);
  }, [playlistId, activeIndex, activeClip?.nodeId, sourceUrl, trimStart, activeClip?.trimEnd]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Adjacent clips can reuse a source after its playback ended.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !sourceUrl) return;
    try {
      if (playing) {
        const playback = video.play();
        if (playback && typeof playback.catch === "function")
          void playback.catch(() => setPlaying(false));
      } else {
        video.pause();
      }
    } catch {
      setPlaying(false);
    }
  }, [playing, sourceUrl, playlistId, activeIndex]);

  // Sequential playback: follow timeupdate until the active clip's trim end, then advance.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const advance = () => {
      const position = clips.findIndex((clip) => clip.index === activeIndex);
      const next = position >= 0 ? clips[position + 1] : undefined;
      if (next) {
        setActiveIndex(next.index);
        return;
      }
      setPlaying(false);
    };
    const onTimeUpdate = () => {
      const time = Number(video.currentTime);
      if (Number.isFinite(time)) setCurrentTime(time);
      if (activeClip && time >= activeClip.trimEnd - 0.01) advance();
    };
    const onEnded = () => advance();
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ended", onEnded);
    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ended", onEnded);
    };
  }, [activeClip, activeIndex, clips]);

  const commit = (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
    if (locked) return;
    editor.commit(update);
  };

  const moveClip = (index: number, direction: -1 | 1) =>
    commit((current) => moveNodeFlowPlaylistClip(current, playlistId, index, index + direction));

  const removeClip = (index: number) =>
    commit((current) => removeNodeFlowPlaylistClip(current, playlistId, index));
  const moveClipTo = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    commit((current) => moveNodeFlowPlaylistClip(current, playlistId, fromIndex, toIndex));
  };
  const removeMissing = () =>
    commit((current) => removeNodeFlowPlaylistMissingClips(current, playlistId));

  const setTrim = (index: number, start: number, end: number) =>
    commit((current) => setNodeFlowPlaylistClipTrim(current, playlistId, index, start, end));

  const addClips = () => {
    if (locked || addableClipIds.length === 0) return;
    commit((current) => addNodeFlowPlaylistClips(current, playlistId, addableClipIds));
    setEditStatus(t("playlist.added", { count: addableClipIds.length }));
  };

  const replaceClip = (index: number, currentSourceId: string) => {
    if (locked || selectedVideoIds.length !== 1) return;
    const selectedId = selectedVideoIds[0];
    if (!selectedId || selectedId === currentSourceId) return;
    commit((current) => replaceNodeFlowPlaylistClip(current, playlistId, index, selectedId));
    setEditStatus(t("playlist.clipReplaced"));
  };

  const downloadOriginals = async () => {
    if (!onDownloadOriginals || originals.length === 0 || locked || downloadingOriginals) return;
    setDownloadingOriginals(true);
    try {
      await onDownloadOriginals(originals);
    } finally {
      setDownloadingOriginals(false);
    }
  };

  const play = () => {
    if (clips.length === 0 || locked) return;
    setPlaying(true);
  };

  const pause = () => setPlaying(false);

  const stop = () => {
    setPlaying(false);
    const first = clips[0];
    setActiveIndex(first?.index ?? 0);
    if (!first) return;
    setCurrentTime(first.trimStart);
    const video = videoRef.current;
    if (!video) return;
    try {
      video.currentTime = first.trimStart;
    } catch {
      // Ignore pre-metadata seek failures.
    }
  };

  const getPlayheadTime = () => {
    const video = videoRef.current;
    return video && Number.isFinite(video.currentTime) ? video.currentTime : currentTime;
  };

  const splitAtPlayhead = () => {
    if (locked || !activeClip) return;
    const time = getPlayheadTime();
    commit((current) => splitNodeFlowPlaylistClip(current, playlistId, activeClip.index, time));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (collapsed || locked || !activeClip || event.defaultPrevented || event.repeat) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (isComposingKey(event.nativeEvent)) return;

    const panel = event.currentTarget;
    const focused = panel.ownerDocument.activeElement;
    if (!focused || event.target !== focused || !panel.contains(focused)) return;
    if (
      focused.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
      ) ||
      panel.contains(focused.closest(dialogSelector))
    )
      return;

    switch (event.key.toLowerCase()) {
      case "c":
        splitAtPlayhead();
        break;
      case "q":
        setTrim(activeClip.index, getPlayheadTime(), activeClip.trimEnd);
        break;
      case "e":
        setTrim(activeClip.index, activeClip.trimStart, getPlayheadTime());
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  // Missing source clips are skipped by the plan; refuse to export an incomplete cut.
  const canExport =
    !locked && !exporting && Boolean(onExport) && plan !== null && summary.missingClipCount === 0;
  const runExport = async (mode: NodeFlowPlaylistExportMode) => {
    if (!canExport || !plan || !onExport || exporting) return;
    setExporting(true);
    try {
      await onExport(plan, mode);
    } finally {
      setExporting(false);
    }
  };

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="nf-playlist-editor nodrag nopan nowheel"
      data-playlist-editor="true"
      aria-label={t("playlist.title")}
    >
      <header className="nf-playlist-header">
        <div className="nf-playlist-heading">
          <span className="nf-playlist-title">{t("playlist.title")}</span>
          <span className="nf-playlist-summary" data-playlist-summary="true">
            {t("playlist.clips", { count: summary.clipCount })} ·{" "}
            {t("playlist.total", { seconds: summary.totalSeconds.toFixed(1) })}
          </span>
          {missingRows.length > 0 && (
            <span className="nf-playlist-missing" role="alert" data-playlist-missing="true">
              {t("playlist.missingClips", { count: missingRows.length })}
              <button
                type="button"
                className="nf-playlist-missing-remove"
                data-playlist-remove-missing="true"
                disabled={locked}
                onClick={removeMissing}
              >
                {t("playlist.removeMissing")}
              </button>
            </span>
          )}
        </div>
        <button
          type="button"
          className="nf-playlist-close"
          data-playlist-collapse="true"
          aria-label={collapsed ? t("playlist.expand") : t("playlist.collapse")}
          title={collapsed ? t("playlist.expand") : t("playlist.collapse")}
          onClick={() => setCollapsed((value) => !value)}
          style={{ marginRight: 6 }}
        >
          {collapsed ? "▸" : "▾"}
        </button>
        <button
          type="button"
          className="nf-playlist-close"
          data-playlist-close="true"
          aria-label={t("playlist.close")}
          title={t("playlist.close")}
          onClick={onClose}
        >
          <FlowIcon name="shortcut-close" />
        </button>
      </header>
      <div className="nf-playlist-body" data-playlist-body="true" hidden={collapsed}>
        <div className="nf-playlist-list">
          <div className="nf-playlist-toolbar">
            <button
              type="button"
              className="nf-playlist-add"
              data-playlist-add="true"
              disabled={locked || addableClipIds.length === 0}
              onClick={addClips}
            >
              {t("playlist.addClip")}
            </button>
            <span className="nf-playlist-hint" data-playlist-edit-status="true">
              {editStatus ??
                (selectedVideoIds.length === 0
                  ? t("playlist.noVideoSelected")
                  : t("playlist.selectionCount", { count: selectedVideoIds.length }))}
            </span>
          </div>
          {rows.length === 0 ? (
            <p className="nf-playlist-empty">{t("playlist.empty")}</p>
          ) : (
            rows.map((row) => {
              if (row.missing) {
                return (
                  <div
                    key={`missing-${row.index}-${row.nodeId}`}
                    className="nf-playlist-clip nf-playlist-clip-missing"
                    data-playlist-clip="true"
                    data-playlist-missing-row="true"
                    data-playlist-clip-index={row.index}
                  >
                    <span className="nf-playlist-clip-number">{row.index + 1}</span>
                    <span className="nf-playlist-clip-title">
                      {t("playlist.missingRow", { id: row.nodeId })}
                    </span>
                    <button
                      type="button"
                      className="nf-playlist-icon-button"
                      data-playlist-remove="true"
                      aria-label={t("playlist.remove")}
                      title={t("playlist.remove")}
                      disabled={locked}
                      onClick={() => removeClip(row.index)}
                    >
                      ✕
                    </button>
                  </div>
                );
              }
              const clip = clipByIndex.get(row.index);
              if (!clip) return null;
              return (
                <fieldset
                  aria-label={clip.title || t("playlist.title")}
                  key={`${clip.nodeId}-${clip.index}`}
                  className="nf-playlist-clip"
                  data-playlist-clip="true"
                  data-playlist-clip-index={clip.index}
                  data-playlist-clip-active={clip.index === activeIndex ? "true" : undefined}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragIndex !== null) moveClipTo(dragIndex, clip.index);
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                >
                  <span
                    className="nf-playlist-drag"
                    data-playlist-drag="true"
                    draggable={!locked}
                    aria-hidden="true"
                    title={t("playlist.dragClip")}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      event.dataTransfer?.setData("text/plain", String(clip.index));
                      setDragIndex(clip.index);
                    }}
                  >
                    ⋮⋮
                  </span>
                  <button
                    type="button"
                    className="nf-playlist-clip-button"
                    onClick={() => {
                      setActiveIndex(clip.index);
                      setPlaying(false);
                    }}
                  >
                    <span className="nf-playlist-clip-number">{clip.index + 1}</span>
                    <span className="nf-playlist-clip-title">
                      {clip.title || t("playlist.title")}
                    </span>
                    <span className="nf-playlist-clip-duration">
                      {formatSeconds(clip.trimEnd - clip.trimStart)}s
                    </span>
                  </button>
                  <div className="nf-playlist-clip-controls">
                    <TrimInput
                      kind="start"
                      label={t("playlist.trimStart")}
                      value={clip.trimStart}
                      disabled={locked}
                      onCommit={(next) => setTrim(clip.index, next, clip.trimEnd)}
                    />
                    <TrimInput
                      kind="end"
                      label={t("playlist.trimEnd")}
                      value={clip.trimEnd}
                      disabled={locked}
                      onCommit={(next) => setTrim(clip.index, clip.trimStart, next)}
                    />
                    <button
                      type="button"
                      className="nf-playlist-icon-button"
                      data-playlist-move-up="true"
                      aria-label={t("playlist.moveUp")}
                      title={t("playlist.moveUp")}
                      disabled={locked || clip.index === 0}
                      onClick={() => moveClip(clip.index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="nf-playlist-icon-button"
                      data-playlist-move-down="true"
                      aria-label={t("playlist.moveDown")}
                      title={t("playlist.moveDown")}
                      disabled={locked || clip.index === clips.length - 1}
                      onClick={() => moveClip(clip.index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="nf-playlist-icon-button"
                      data-playlist-remove="true"
                      aria-label={t("playlist.remove")}
                      title={t("playlist.remove")}
                      disabled={locked}
                      onClick={() => removeClip(clip.index)}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="nf-playlist-ranges">
                    <input
                      type="range"
                      className="nf-playlist-range"
                      data-playlist-trim-range-start="true"
                      aria-label={t("playlist.trimStart")}
                      min={0}
                      max={Math.max(clip.duration, 0.5)}
                      step={0.1}
                      value={Math.min(clip.trimStart, clip.duration)}
                      disabled={locked}
                      onChange={(event) =>
                        setTrim(clip.index, Number(event.target.value), clip.trimEnd)
                      }
                    />
                    <input
                      type="range"
                      className="nf-playlist-range"
                      data-playlist-trim-range-end="true"
                      aria-label={t("playlist.trimEnd")}
                      min={0}
                      max={Math.max(clip.duration, 0.5)}
                      step={0.1}
                      value={Math.min(clip.trimEnd, clip.duration)}
                      disabled={locked}
                      onChange={(event) =>
                        setTrim(clip.index, clip.trimStart, Number(event.target.value))
                      }
                    />
                  </div>
                  <div className="nf-playlist-row-actions">
                    <button
                      type="button"
                      className="nf-playlist-row-action"
                      data-playlist-replace="true"
                      disabled={
                        locked ||
                        selectedVideoIds.length !== 1 ||
                        selectedVideoIds[0] === clip.nodeId
                      }
                      title={
                        selectedVideoIds.length === 1
                          ? t("playlist.replaceWithSelected")
                          : t("playlist.replaceNeedsOne")
                      }
                      onClick={() => replaceClip(clip.index, clip.nodeId)}
                    >
                      {t("playlist.replaceWithSelected")}
                    </button>
                    <button
                      type="button"
                      className="nf-playlist-row-action"
                      data-playlist-locate="true"
                      disabled={!onLocate}
                      onClick={() => onLocate?.(clip.nodeId)}
                    >
                      {t("playlist.locateSource")}
                    </button>
                  </div>
                </fieldset>
              );
            })
          )}
        </div>

        <section className="nf-playlist-preview-section">
          {activeClip?.url ? (
            <video
              ref={videoRef}
              className="nf-playlist-preview"
              data-playlist-preview="true"
              src={activeClip.url}
              muted={muted}
              playsInline
              preload="metadata"
              aria-label={activeClip.title || t("playlist.title")}
            />
          ) : (
            <p className="nf-playlist-empty">{t("playlist.invalidClip")}</p>
          )}
          <div className="nf-playlist-transport">
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-play="true"
              disabled={locked || clips.length === 0 || playing}
              onClick={play}
            >
              {t("playlist.play")}
            </button>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-pause="true"
              disabled={!playing}
              onClick={pause}
            >
              {t("playlist.pause")}
            </button>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-stop="true"
              disabled={clips.length === 0}
              onClick={stop}
            >
              {t("playlist.stop")}
            </button>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-mute="true"
              disabled={!activeClip}
              aria-pressed={!muted}
              onClick={() => setMuted((value) => !value)}
            >
              {muted ? t("playlist.unmute") : t("playlist.mute")}
            </button>
            <span className="nf-playlist-time" data-playlist-time="true">
              {formatSeconds(currentTime)} / {formatSeconds(summary.totalSeconds)}s
            </span>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-split="true"
              disabled={locked || !activeClip}
              onClick={splitAtPlayhead}
            >
              {t("playlist.split")}
            </button>
          </div>
          <p className="nf-playlist-hint" data-playlist-shortcuts="true">
            {t("playlist.shortcutsHint")}
          </p>
        </section>
        <footer className="nf-playlist-footer">
          <div className="nf-playlist-export-row">
            {plan && (
              <select
                className="h-[26px] rounded-full border border-border bg-background px-2 text-xs text-foreground disabled:opacity-50"
                data-playlist-quality="true"
                aria-label={t("timeline.quality")}
                title={t("timeline.qualityHint")}
                value={plan.exportQuality}
                disabled={locked || exporting}
                onChange={(event) => {
                  const quality = event.target.value;
                  if (isNodeFlowFilmQuality(quality))
                    commit((current) =>
                      setNodeFlowPlaylistExportQuality(current, playlistId, quality),
                    );
                }}
              >
                {NODE_FLOW_FILM_QUALITIES.map((quality) => (
                  <option key={quality} value={quality}>
                    {t(`timeline.quality${quality}`)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="nf-playlist-export"
              data-playlist-export="true"
              disabled={!canExport}
              onClick={() => void runExport("download")}
            >
              {t("playlist.export")}
            </button>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-export-canvas="true"
              disabled={!canExport}
              onClick={() => void runExport("canvas")}
            >
              {t("playlist.exportToCanvas")}
            </button>
            <button
              type="button"
              className="nf-playlist-action"
              data-playlist-download-originals="true"
              disabled={
                locked || !onDownloadOriginals || originals.length === 0 || downloadingOriginals
              }
              onClick={() => void downloadOriginals()}
            >
              {t("playlist.downloadOriginals")}
            </button>
          </div>
          <p className="nf-playlist-hint" data-playlist-export-status="true">
            {canExport ? t("playlist.exportHint") : t("playlist.noExport")}
          </p>
          {locked && (
            <p className="nf-playlist-locked" data-playlist-locked="true">
              {t("playlist.lockedHint")}
            </p>
          )}
        </footer>
      </div>
    </aside>
  );
}

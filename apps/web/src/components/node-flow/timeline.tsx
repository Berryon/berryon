import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { NODE_FLOW_MUSIC_TRACKS, type NodeFlowDocument } from "@repo/shared";
import { type Ref, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { isComposingKey } from "@/lib/ime-keyboard";
import type {
  NodeFlowFilmExportOptions,
  NodeFlowFilmExportProgress,
  NodeFlowFilmExportResult,
} from "@/lib/node-flow-film-export";
import {
  addNodeFlowTimelineShot,
  audioDisplayName,
  buildNodeFlowTimeline,
  getNodeFlowTimelineCandidateShots,
  getNodeFlowVoiceoverCandidates,
  type NodeFlowTimelinePlan,
  removeNodeFlowTimelineShot,
  setNodeFlowTimelineAudio,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import { NodeFlowEditorHandoff } from "./editor-handoff";
import type { NodeFlowFilmEditorProps } from "./film-editor";
import {
  type Commit,
  clock,
  filmCut,
  frameAt,
  reorder,
  startOf,
  type Trim,
} from "./film-editor-cut";
import { fieldClass, Inspector } from "./film-editor-inspector";
import { FilmPreview } from "./film-editor-preview";
import { FilmStrip } from "./film-editor-strip";
import { VoiceoverControl } from "./timeline-voiceover";
import { type BeginVoiceoverChange, useVoiceoverChanges } from "./voiceover-changes";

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
  history?: Pick<NodeFlowFilmEditorProps["editor"], "undo" | "redo" | "canUndo" | "canRedo">;
  name?: string;
  locked?: boolean;
  closeInspector?: React.RefObject<(() => void) | null>;
  onClose?: () => void;
  /** Receives the edited document; the canvas owner commits it once (undo step + autosave). */
  onChange: (next: NodeFlowDocument) => boolean | undefined;
  /**
   * Optional owner-side functional commit. When present, async upload completions hand the owner
   * an updater instead of a value snapshot, so the owner reads its freshest document at commit
   * time. Owners that only accept whole documents can omit it; this component then serialises
   * commits and tracks the latest accepted document itself.
   */
  onCommit?: (
    update: (current: NodeFlowDocument) => NodeFlowDocument,
    group?: string,
  ) => boolean | undefined;
  /** Optional sink (tests/embedding) replacing the real export engine. */
  onExport?: NodeFlowTimelineExport;
  /** Optional upload sink; without it the upload buttons stay disabled. */
  onUploadAudio?: NodeFlowTimelineAudioUpload;
  beginVoiceoverChange?: BeginVoiceoverChange;
  open?: boolean;
  /** Locates a shot's node on the canvas. */
  onSelectShot?: (nodeId: string) => void;
  handleRef?: Ref<NodeFlowTimelineHandle>;
  onExportingChange?: (exporting: boolean) => void;
}

export interface NodeFlowTimelineHandle {
  exportFilm: () => void;
  revealExport: () => void;
}

const COMMIT_RETRY_DELAYS: readonly number[] = [400, 800, 1200];

const MUSIC_TRACK_LABEL_KEYS: Record<string, string> = {
  none: "timeline.musicNone",
  "rain-ambient": "timeline.musicRain",
  "soft-pulse": "timeline.musicSoftPulse",
  "night-air": "timeline.musicNightAir",
};

export function NodeFlowTimeline({
  document,
  onChange,
  onCommit,
  onExport,
  onUploadAudio,
  beginVoiceoverChange,
  open = true,
  history,
  name,
  locked = false,
  onClose,
  handleRef,
  onExportingChange,
  closeInspector,
}: NodeFlowTimelineProps) {
  const { t } = useTranslation("nodeFlow");
  const plan = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const beginChange = useVoiceoverChanges(plan.shots, beginVoiceoverChange);
  const candidateShots = useMemo(() => getNodeFlowTimelineCandidateShots(document), [document]);
  const audioNodes = useMemo(() => getNodeFlowVoiceoverCandidates(document), [document]);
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
  const blocked = useRef(locked);
  blocked.current = locked;
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const attemptTimelineCommit: Commit = (update, group) => {
    if (!live.current || blocked.current) return false;
    const commit = onCommitRef.current;
    if (commit) return commit(update, group) !== false;
    const next = update(latestDocumentRef.current);
    if (onChangeRef.current(next) === false) return false;
    latestDocumentRef.current = next;
    return true;
  };

  /** Busy/conflict can clear before the retry window ends; retry with backoff. */
  const retryTimelineCommit = async (attempt: () => boolean) => {
    for (const delay of COMMIT_RETRY_DELAYS) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (attempt()) return true;
    }
    return false;
  };

  /**
   * Serialise async timeline patches so two uploads finishing in the same tick apply one after the
   * other instead of both replacing the same snapshot (music and voiceover must both survive).
   * An idle queue still commits synchronously so clear/rewrite actions land in the same click.
   */
  const applyTimelineUpdate = (
    update: (current: NodeFlowDocument) => NodeFlowDocument,
    isCurrent?: () => boolean,
  ) => {
    // A newer choice can supersede this patch while queued or waiting for a busy owner.
    const attempt = () => isCurrent?.() === false || attemptTimelineCommit(update);
    const commit = () => (attempt() ? Promise.resolve(true) : retryTimelineCommit(attempt));
    const runsImmediately = pendingCommitsRef.current === 0;
    pendingCommitsRef.current += 1;
    const run = runsImmediately ? commit() : commitQueueRef.current.then(commit);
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

  const commit: Commit = (update, group) => !locked && attemptTimelineCommit(update, group);
  const [subtitles, setSubtitles] = useState(true);
  const cut = useMemo(() => filmCut(plan), [plan]);
  const output = useMemo(() => (subtitles ? cut : filmCut(cut, false)), [cut, subtitles]);
  const { shots, totalSeconds } = cut;
  const [selection, select] = useState<string | null>(shots[0]?.nodeId ?? null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    if (!closeInspector || !mobile) return;
    closeInspector.current = () => setMobile(false);
    return () => {
      closeInspector.current = null;
    };
  }, [closeInspector, mobile]);
  const [position, setPosition] = useState(0);
  const [playing, play] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [trim, setTrim] = useState<Trim | null>(null);
  const selected =
    selection === null ? undefined : (shots.find((s) => s.nodeId === selection) ?? shots[0]);
  const time = Math.min(position, totalSeconds);
  const audio = plan.audio;
  const track = audio.musicUrl
    ? audioDisplayName(audio.musicUrl, audio.musicName)
    : audio.musicTrack !== "none"
      ? t(MUSIC_TRACK_LABEL_KEYS[audio.musicTrack] ?? "timeline.musicNone")
      : null;
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [musicUploading, setMusicUploading] = useState(false);
  const [musicUploadError, setMusicUploadError] = useState(false);
  const musicChoice = useRef(0);
  const changeMusicTrack = (value: string) => {
    musicChoice.current++;
    setMusicUploading(false);
    const option = NODE_FLOW_MUSIC_TRACKS.find((o) => o === value);
    setMusicUploadError(
      !commit((doc) => {
        if (option)
          return setNodeFlowTimelineAudio(doc, {
            musicTrack: option,
            musicUrl: null,
            musicName: null,
          });
        const node = doc.nodes.find((n) => n.type === "audio" && `node:${n.id}` === value);
        return node?.media?.url
          ? setNodeFlowTimelineAudio(doc, {
              musicUrl: node.media.url,
              musicName: node.title || t("timeline.untitledAudio"),
            })
          : doc;
      }),
    );
  };
  async function uploadMusicFile(file?: File) {
    if (!file || !onUploadAudio) return;
    const choice = ++musicChoice.current;
    const valid = () => live.current && choice === musicChoice.current;
    setMusicUploading(true);
    setMusicUploadError(false);
    try {
      const uploaded = await onUploadAudio(file, { kind: "music" });
      const saved = await applyTimelineUpdate(
        (doc) =>
          setNodeFlowTimelineAudio(doc, { musicUrl: uploaded.url, musicName: uploaded.name }),
        valid,
      );
      if (!saved && valid()) setMusicUploadError(true);
    } catch {
      if (valid()) setMusicUploadError(true);
    } finally {
      if (valid()) setMusicUploading(false);
    }
  }
  if (!open) return null;
  const pause = () => play(false);
  const toggle = () => {
    if (!shots.length) return;
    if (time >= totalSeconds) setPosition(0);
    play(!playing);
  };
  const seek = (n: number) => {
    pause();
    setPosition(Math.min(totalSeconds, Math.max(0, n)));
  };
  const pick = (id: string, n: number) => {
    select(id);
    seek(n);
  };
  const canDelete =
    !locked && (selected ? plan.shots.length > 1 : Boolean(track) && shots.length > 0);
  const remove = () => {
    if (!canDelete) return;
    if (!selected) {
      changeMusicTrack("none");
      return;
    }
    const index = shots.indexOf(selected);
    if (commit((doc) => removeNodeFlowTimelineShot(doc, selected.nodeId))) {
      const next = shots[index + 1] ?? shots[index - 1];
      if (next)
        pick(next.nodeId, startOf(shots, selected.nodeId) - (shots[index + 1] ? 0 : next.duration));
      else {
        select(null);
        seek(0);
      }
    }
  };
  const onSeek = (n: number) => {
    const frame = frameAt(shots, n);
    if (frame && selection !== null) select(frame.shot.nodeId);
    seek(n);
  };
  const displayTime = trim
    ? startOf(shots, trim.nodeId) +
      (trim.edge === "end" ? trim.trimEnd : trim.trimStart) -
      (selected?.trimStart ?? 0)
    : time;
  const step = (direction: number) => onSeek(time + direction / 30);
  const transport = (direction: number) => {
    const frame = frameAt(shots, time);
    if (!frame) return;
    onSeek(
      direction === 1
        ? frame.start + frame.shot.duration
        : frame.offset > 0.15
          ? frame.start
          : frame.start - (shots[frame.index - 1]?.duration ?? 0),
    );
  };
  const icon = "size-8 rounded-full";
  const source = (
    <div className="grid gap-2">
      <select
        data-timeline-music
        aria-label={t("timeline.music")}
        className={fieldClass}
        value={audio.musicUrl ? "custom" : audio.musicTrack}
        onChange={(event) => changeMusicTrack(event.target.value)}
      >
        {audio.musicUrl && <option value="custom">{track}</option>}
        {NODE_FLOW_MUSIC_TRACKS.map((option) => (
          <option key={option} value={option}>
            {t(MUSIC_TRACK_LABEL_KEYS[option] ?? "timeline.musicNone")}
          </option>
        ))}
        {audioNodes.length > 0 && (
          <optgroup label={t("audioNode.pickMusic")}>
            {audioNodes.map((node) => (
              <option key={node.nodeId} value={`node:${node.nodeId}`}>
                {node.title || t("timeline.untitledAudio")}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {onUploadAudio && (
        <Button
          size="sm"
          variant="ghost"
          className="justify-start text-xs"
          disabled={musicUploading}
          onClick={() => musicInputRef.current?.click()}
        >
          <UploadSimpleIcon />
          {musicUploading ? (
            <Shimmer>{t("timeline.uploading")}</Shimmer>
          ) : (
            t("timeline.uploadMusic")
          )}
        </Button>
      )}
      {musicUploadError && (
        <p className="text-destructive" role="alert" data-timeline-music-upload-error>
          {t("timeline.uploadFailed")}
        </p>
      )}
    </div>
  );
  return (
    <div
      tabIndex={-1}
      role="application"
      aria-label={t("timeline.film")}
      data-film-workspace
      data-canvas-shortcuts="off"
      className="flex h-full min-h-0 flex-col text-[13px] outline-none"
      onKeyDown={(e) => {
        if (
          e.defaultPrevented ||
          isComposingKey(e.nativeEvent) ||
          !e.currentTarget.contains(e.target as Node) ||
          isEditableKeyboardTarget(e.target)
        )
          return;

        if (e.altKey) return;
        if (e.metaKey || e.ctrlKey) {
          if (e.key.toLowerCase() !== "z" || locked || !history) return;
          e.preventDefault();
          if (!e.repeat) {
            pause();
            if (e.shiftKey) history.redo();
            else history.undo();
          }
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
        if (
          e.key === " " &&
          !(e.target as Element).closest('[role="switch"],summary,[aria-haspopup="menu"]')
        ) {
          e.preventDefault();
          if (!e.repeat) toggle();
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          if (!e.repeat) remove();
        }
      }}
    >
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 sm:px-5">
        {onClose && (
          <Button
            className={icon}
            variant="ghost"
            size="icon"
            aria-label={t("close")}
            onClick={onClose}
          >
            <ArrowLeftIcon />
          </Button>
        )}
        <h1 className="truncate text-sm font-medium">{name || t("timeline.film")}</h1>
        <span className="mr-auto text-xs tabular-nums text-muted-foreground">
          {clock(totalSeconds)}
        </span>
        <NodeFlowEditorHandoff
          plan={output}
          film={{ sink: onExport, handleRef, onBusy: onExportingChange, pause }}
        />
      </header>
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col px-3 pt-4 sm:px-6 sm:pt-6">
          <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
            <FilmPreview
              plan={output}
              time={time}
              playing={playing}
              trim={trim}
              onTime={(n) => {
                setPosition(n);
                if (n >= totalSeconds) pause();
              }}
              onPause={pause}
              onToggle={toggle}
            />
          </div>
          <div className="mx-auto flex h-14 w-full max-w-xl shrink-0 items-center gap-2 sm:gap-3 text-[11px] tabular-nums text-muted-foreground">
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                className={icon}
                variant="ghost"
                aria-label={t("timeline.previous")}
                disabled={!time}
                onClick={() => transport(-1)}
              >
                <SkipBackIcon />
              </Button>
              <Button
                size="icon"
                variant="secondary"
                className="size-8 rounded-full bg-foreground text-background hover:bg-foreground/90"
                disabled={!shots.length}
                aria-label={t(playing ? "playlist.pause" : "playlist.play")}
                onClick={toggle}
              >
                {playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
              </Button>
              <Button
                size="icon"
                className={icon}
                variant="ghost"
                aria-label={t("timeline.next")}
                disabled={time >= totalSeconds}
                onClick={() => transport(1)}
              >
                <SkipForwardIcon />
              </Button>
            </div>
            <span className="text-foreground">{clock(displayTime, true)}</span>
            <input
              type="range"
              aria-label={t("timeline.seek")}
              onKeyDown={(event) => {
                if (event.key === " ") {
                  event.preventDefault();
                  if (!event.repeat) toggle();
                }
              }}
              className="h-1 min-w-0 flex-1 cursor-pointer accent-foreground [&::-webkit-slider-thumb]:scale-75"
              min={0}
              max={totalSeconds}
              step={1 / 30}
              value={displayTime}
              onChange={(event) => onSeek(Number(event.target.value))}
            />
            {clock(totalSeconds, true)}
          </div>
        </div>
        {shots.length > 0 && (
          <aside
            className={cn(
              "z-10 w-72 shrink-0 overflow-y-auto overscroll-contain border-l border-border bg-card max-md:absolute max-md:inset-0 max-md:w-full",
              !mobile && "max-md:hidden",
            )}
          >
            <Button
              size="icon"
              variant="ghost"
              className="float-right m-2 size-8 md:hidden"
              aria-label={t("close")}
              onClick={() => setMobile(false)}
            >
              <XIcon />
            </Button>
            <Inspector
              plan={cut}
              shot={selected}
              music={track}
              locked={locked}
              commit={commit}
              subtitles={subtitles}
              onSubtitles={setSubtitles}
              source={source}
              voiceover={
                selected && (
                  <VoiceoverControl
                    key={selected.nodeId}
                    shot={selected}
                    audioNodes={audioNodes}
                    beginChange={beginChange}
                    uploadAudio={onUploadAudio}
                    apply={applyTimelineUpdate}
                  />
                )
              }
            />
          </aside>
        )}
      </div>
      <input
        type="file"
        ref={musicInputRef}
        accept="audio/*"
        hidden
        data-timeline-music-upload-input
        onChange={(event) => {
          void uploadMusicFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <section className="shrink-0 border-t border-border bg-card">
        <div className="flex h-11 justify-between items-center px-2 sm:px-4">
          <div className="flex items-center">
            {history && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className={icon}
                  title={t("undo")}
                  aria-label={t("undo")}
                  disabled={locked || !history.canUndo}
                  onClick={() => {
                    pause();
                    history.undo();
                  }}
                >
                  <ArrowCounterClockwiseIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={icon}
                  title={t("redo")}
                  aria-label={t("redo")}
                  disabled={locked || !history.canRedo}
                  onClick={() => {
                    pause();
                    history.redo();
                  }}
                >
                  <ArrowClockwiseIcon />
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className={icon}
              data-timeline-remove-shot
              title={t(selected ? "timeline.removeShot" : "timeline.removeMusic")}
              aria-label={t(selected ? "timeline.removeShot" : "timeline.removeMusic")}
              disabled={!canDelete}
              onClick={remove}
            >
              <TrashIcon />
            </Button>
          </div>
          <div className="flex min-w-0 items-center justify-end">
            {shots.length < plan.shots.length && (
              <span className="mr-3 truncate text-[11px] text-muted-foreground">
                {t("timeline.skipped")}
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className={icon}
              disabled={!shots.length || zoom <= 0.5}
              aria-label={t("timeline.zoomOut")}
              onClick={() => setZoom(zoom / 2)}
            >
              <MinusIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={icon}
              disabled={!shots.length || zoom >= 8}
              aria-label={t("timeline.zoomIn")}
              onClick={() => setZoom(zoom * 2)}
            >
              <PlusIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 md:hidden"
              disabled={!shots.length}
              aria-label={t("timeline.settings")}
              onClick={() => setMobile(!mobile)}
            >
              <SlidersHorizontalIcon />
            </Button>
          </div>
        </div>
        <FilmStrip
          plan={cut}
          selected={selected?.nodeId ?? null}
          time={time}
          zoom={zoom}
          locked={locked}
          playing={playing}
          candidates={candidateShots.filter((s) => s.hasMedia)}
          music={track}
          onMusic={() => {
            select(null);
            setMobile(window.matchMedia?.("(max-width: 767px)").matches ?? false);
          }}
          onAdd={(id) => {
            if (commit((doc) => addNodeFlowTimelineShot(doc, id))) pick(id, totalSeconds);
          }}
          onSeek={onSeek}
          onPick={(id, n) => {
            pick(id, n);
            setMobile(false);
          }}
          onReorder={(id, target) => {
            const next = filmCut(buildNodeFlowTimeline(reorder(document, id, target)));
            if (commit((doc) => reorder(doc, id, target))) pick(id, startOf(next.shots, id));
          }}
          onTrim={({ nodeId, trimStart, trimEnd, edge }) => {
            if (commit((doc) => updateNodeFlowTimelineShot(doc, nodeId, { trimStart, trimEnd })))
              pick(
                nodeId,
                startOf(shots, nodeId) + (edge === "end" ? trimEnd - trimStart - 0.001 : 0),
              );
          }}
          onPreview={setTrim}
        />
      </section>
    </div>
  );
}

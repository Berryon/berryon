import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowsClockwiseIcon,
  FilmStripIcon,
  GearSixIcon,
  MinusIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import { type ReactNode, type Ref, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAudioPeaks } from "@/hooks/use-audio-peaks";
import { isComposingKey } from "@/lib/ime-keyboard";
import type {
  NodeFlowFilmExportOptions,
  NodeFlowFilmExportProgress,
  NodeFlowFilmExportResult,
} from "@/lib/node-flow-film-export";
import { filmClipClock, filmSpeechUrls, planFilmLive } from "@/lib/node-flow-film-live";
import {
  countPendingFilmAudio,
  getFilmMusicUrl,
  isFilmMusicPending,
} from "@/lib/node-flow-film-sound";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelinePlan,
  removeNodeFlowTimelineShot,
  setNodeFlowTimelineCaptions,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import { useOptionalNodeFlowUI } from "./context";
import { NodeFlowEditorHandoff } from "./editor-handoff";
import type { NodeFlowFilmEditorProps } from "./film-editor";
import { clock, filmCut, frameAt, reorder, type Shot, startOf, type Trim } from "./film-editor-cut";
import { Inspector } from "./film-editor-inspector";
import { LiveShot, type RemakeShot } from "./film-editor-live";
import { ClipPicker, MusicPicker } from "./film-editor-pickers";
import { FilmPreview } from "./film-editor-preview";
import { FilmStrip } from "./film-editor-strip";
import { FilmTransport } from "./film-editor-transport";
import { appendFilmClips, useTimelineData } from "./timeline-data";
import { type RequestFilmVoice, VoiceoverControl } from "./timeline-voiceover";
import type { BeginVoiceoverChange } from "./voiceover-changes";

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
  onSelectedShotChange?: (nodeId: string | undefined) => void;
  onRequestVoice?: RequestFilmVoice;
  onRemakeShot?: RemakeShot;
  failedVoiceIds?: ReadonlySet<string>;
  request?: FilmEditorRequest;
  onRequestHandled?: () => void;
  confirmPendingExport?: (count: number) => Promise<boolean>;
  headerStart?: ReactNode;
  headerEnd?: ReactNode;
  compact?: boolean;
  handleRef?: Ref<NodeFlowTimelineHandle>;
  onExportingChange?: (exporting: boolean) => void;
}

export interface FilmEditorRequest {
  shotId?: string;
  play?: boolean;
}

export interface NodeFlowTimelineHandle {
  exportFilm: () => void;
  revealExport: () => void;
}

const inLivePanel = (target: EventTarget) =>
  target instanceof Element && !!target.closest("[data-film-live]");
const isGenerating = (status: Shot["status"]) =>
  ["running", "queued", "submitting", "cancelling"].includes(status);

export function NodeFlowTimeline(props: NodeFlowTimelineProps) {
  const {
    document,
    locked = false,
    onUploadAudio,
    onExport,
    open = true,
    history,
    name,
    onClose,
    handleRef,
    onExportingChange,
    closeInspector,
    onSelectedShotChange,
    onRequestVoice,
    onRemakeShot,
    failedVoiceIds,
    request,
    onRequestHandled,
    confirmPendingExport,
    headerStart,
    headerEnd,
    compact = false,
  } = props;
  const { t } = useTranslation("nodeFlow");
  const isNodeSubmitting = useOptionalNodeFlowUI()?.isNodeSubmitting;
  const {
    plan,
    beginChange,
    commit,
    applyTimelineUpdate,
    videos,
    audioNodes,
    track,
    tracks,
    current,
    musicInputRef,
    musicUploading,
    musicUploadError,
    changeMusicTrack,
    uploadMusicFile,
  } = useTimelineData(props);
  const [musicOpen, setMusicOpen] = useState(false);
  const subtitles = plan.captions !== false;
  const cut = useMemo(() => filmCut(plan), [plan]);
  const output = useMemo(() => (subtitles ? cut : filmCut(cut, false)), [cut, subtitles]);
  const { shots, totalSeconds } = cut;
  const peaks = useAudioPeaks([
    ...shots.map((shot) => shot.voiceoverUrl),
    getFilmMusicUrl(plan.audio),
    ...filmSpeechUrls(cut),
  ]);
  const live = useMemo(() => planFilmLive(output, peaks), [output, peaks]);
  const voiceSeconds = useCallback(
    (shot: Shot) => peaks.get(shot.voiceoverUrl ?? "")?.seconds ?? shot.voiceoverSeconds,
    [peaks],
  );
  const busyShots = JSON.stringify(
    shots
      .filter((shot) => shot.voiceoverNodeId && isNodeSubmitting?.(shot.voiceoverNodeId))
      .map((shot) => shot.nodeId),
  );
  const generatingVoices = useMemo(
    () => new Set<string>(JSON.parse(busyShots) as string[]),
    [busyShots],
  );
  const musicBusy = !!plan.audio.musicNodeId && !!isNodeSubmitting?.(plan.audio.musicNodeId);
  const [selection, select] = useState<string | null | undefined>(shots[0]?.nodeId);
  const [picked, setPicked] = useState(false);
  const [panelOpen, setMobile] = useState(false);
  const mobile = panelOpen && compact;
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
  const [framesShown, setFramesShown] = useState(false);
  const showFrames = useCallback(() => setFramesShown(true), []);
  const [trim, setTrim] = useState<Trim | null>(null);
  const selected =
    selection == null ? undefined : (shots.find((s) => s.nodeId === selection) ?? shots[0]);
  const time = Math.min(position, totalSeconds);
  const reported = picked ? selected?.nodeId : undefined;
  useEffect(() => {
    onSelectedShotChange?.(reported);
  }, [onSelectedShotChange, reported]);
  useEffect(() => () => onSelectedShotChange?.(undefined), [onSelectedShotChange]);
  useEffect(() => {
    if (!request) return;
    onRequestHandled?.();
    setMusicOpen(false);
    if (request.play) {
      setPosition(0);
      play(shots.length > 0);
      return;
    }
    if (!request.shotId || !shots.some((shot) => shot.nodeId === request.shotId)) return;
    play(false);
    setPicked(true);
    select(request.shotId);
    setPosition(startOf(shots, request.shotId));
  }, [request, onRequestHandled, shots]);
  if (!open) return null;
  const pause = () => play(false);
  const toggle = () => {
    if (!shots.length) return;
    setMusicOpen(false);
    if (time >= totalSeconds) setPosition(0);
    play(!playing);
  };
  const seek = (n: number) => {
    pause();
    setPosition(Math.min(totalSeconds, Math.max(0, n)));
  };
  const pick = (id: string, n: number) => {
    setPicked(true);
    select(id);
    seek(n);
  };
  const musicSelected = selection === null && Boolean(track);
  const canDelete =
    !locked && (selected ? plan.shots.length > 1 : musicSelected && shots.length > 0);
  const remove = () => {
    if (!canDelete) return;
    if (!selected) {
      changeMusicTrack("none");
      select(undefined);
      return;
    }
    const index = shots.indexOf(selected);
    if (commit((doc) => removeNodeFlowTimelineShot(doc, selected.nodeId))) {
      const next = shots[index + 1] ?? shots[index - 1];
      if (next)
        pick(next.nodeId, startOf(shots, selected.nodeId) - (shots[index + 1] ? 0 : next.duration));
      else {
        select(undefined);
        seek(0);
      }
    }
  };
  const onSeek = (n: number) => {
    const frame = frameAt(shots, n);
    if (frame && selection != null) select(frame.shot.nodeId);
    seek(n);
  };
  const displayTime = trim
    ? startOf(shots, trim.nodeId) +
      (trim.edge === "end" ? trim.trimEnd : trim.trimStart) -
      (selected?.trimStart ?? 0)
    : time;
  const step = (direction: number) => onSeek(time + direction / 30);
  const icon = "size-8 rounded-full";
  const source = (
    <div className="flex gap-1">
      <Button
        variant="secondary"
        className="flex-1 rounded-xl text-xs"
        size="sm"
        data-film-replace
        onClick={() => {
          pause();
          setMusicOpen(true);
        }}
      >
        <ArrowsClockwiseIcon />
        {t("timeline.replace")}
      </Button>
      <Button variant="ghost" className="flex-1 rounded-xl text-xs" size="sm" onClick={remove}>
        <TrashIcon />
        {t("timeline.removeMusic")}
      </Button>
    </div>
  );
  const generating = plan.shots.filter((s) => !s.mediaUrl && isGenerating(s.status)).length;
  const showFilm = () => {
    select(undefined);
    setMobile(compact);
  };
  const picker = {
    videos,
    shots: plan.shots,
    locked,
    onOpen: pause,
    onAdd: (ids: string[]) => {
      const first = ids[0];
      if (!first) return false;
      const ok = commit((doc) => appendFilmClips(doc, ids));
      if (ok) {
        pick(first, totalSeconds);
        setMobile(false);
      }
      return ok;
    },
  };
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

        if (e.altKey || (!e.metaKey && !e.ctrlKey && inLivePanel(e.target))) return;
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
          !(e.target as Element).closest(
            '[role="switch"],summary,[aria-haspopup="menu"],[data-film-voice-play]',
          )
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
      <header className="relative z-20 flex h-[53px] shrink-0 items-center gap-2 border-b border-border bg-card px-3 sm:px-5">
        {headerStart}
        <div className="mr-auto min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-medium">{name || t("timeline.film")}</h1>
            <span className="text-xs tabular-nums text-muted-foreground">
              {clock(totalSeconds)}
            </span>
          </div>
          {generating > 0 && (
            <span className="block truncate text-[11px] text-muted-foreground md:hidden">
              {t("timeline.generating", { count: generating })}
            </span>
          )}
        </div>
        {generating > 0 && (
          <span className="hidden text-xs text-muted-foreground md:inline">
            {t("timeline.generating", { count: generating })}
          </span>
        )}
        {shots.length > 0 && (
          <Button
            data-film-settings
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-2 text-xs sm:px-3"
            title={t("timeline.filmSettings")}
            aria-label={t("timeline.filmSettings")}
            aria-pressed={!selected && !musicSelected}
            onClick={showFilm}
          >
            <GearSixIcon />
            <span className="hidden sm:inline">{t("timeline.filmSettings")}</span>
          </Button>
        )}
        {shots.length > 0 && (
          <NodeFlowEditorHandoff
            plan={output}
            film={{
              sink: onExport,
              handleRef,
              onBusy: onExportingChange,
              pause,
              pendingAudio: countPendingFilmAudio(output, isNodeSubmitting),
              confirmPending: confirmPendingExport,
            }}
          />
        )}
        {headerEnd}
      </header>
      {!shots.length ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-sm">
          <FilmStripIcon size={32} className="text-muted-foreground" />
          <span>{t(videos.length ? "timeline.empty" : "timeline.noFinished")}</span>
          {videos.length ? (
            <ClipPicker {...picker} placement="empty" />
          ) : (
            <Button variant="secondary" size="sm" className="rounded-full" onClick={onClose}>
              {t("timeline.backCanvas")}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="relative flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col px-3 pt-4 sm:px-6 sm:pt-6">
              <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
                <FilmPreview
                  plan={output}
                  time={time}
                  playing={playing}
                  trim={trim}
                  live={live}
                  voiceSeconds={voiceSeconds}
                  onSettled={showFrames}
                  onTime={(n) => {
                    setPosition(n);
                    if (n >= totalSeconds) pause();
                  }}
                  onPause={pause}
                  onToggle={toggle}
                />
              </div>
              <FilmTransport
                shots={shots}
                time={time}
                totalSeconds={totalSeconds}
                displayTime={displayTime}
                playing={playing}
                toggle={toggle}
                onSeek={onSeek}
              />
            </div>
            <aside
              className={cn(
                "z-10 shrink-0 overflow-y-auto overscroll-contain border-border bg-card",
                compact
                  ? "absolute inset-y-0 right-0 w-full sm:w-80 sm:border-l sm:shadow-2xl"
                  : "w-72 border-l",
                compact && !mobile && "hidden",
              )}
            >
              {compact && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="float-right m-2 size-8"
                  aria-label={t("close")}
                  onClick={() => setMobile(false)}
                >
                  <XIcon />
                </Button>
              )}
              <Inspector
                plan={cut}
                shot={selected}
                music={track}
                locked={locked}
                commit={commit}
                subtitles={subtitles}
                onSubtitles={(value) => commit((doc) => setNodeFlowTimelineCaptions(doc, value))}
                musicSelected={musicSelected}
                source={source}
                live={
                  selected &&
                  plan.live?.enabled && (
                    <LiveShot
                      key={selected.nodeId}
                      document={document}
                      shot={selected}
                      commit={commit}
                      clock={filmClipClock(selected, peaks.get(selected.mediaUrl ?? ""))}
                      offset={
                        selected.trimStart +
                        Math.min(
                          selected.duration,
                          Math.max(0, time - startOf(shots, selected.nodeId)),
                        )
                      }
                      generating={
                        !!isNodeSubmitting?.(selected.nodeId) || isGenerating(selected.status)
                      }
                      onRemake={onRemakeShot}
                      onSeek={(seconds) =>
                        seek(startOf(shots, selected.nodeId) + seconds - selected.trimStart)
                      }
                    />
                  )
                }
                voiceover={
                  selected && (
                    <VoiceoverControl
                      key={selected.nodeId}
                      document={document}
                      shot={selected}
                      peaks={peaks.get(selected.voiceoverUrl ?? "")}
                      seconds={voiceSeconds(selected)}
                      generating={generatingVoices.has(selected.nodeId)}
                      failed={failedVoiceIds?.has(selected.voiceoverNodeId ?? "")}
                      filmPlaying={playing}
                      disabled={locked}
                      onPlay={pause}
                      onRequestVoice={onRequestVoice}
                      audioNodes={audioNodes}
                      beginChange={beginChange}
                      uploadAudio={onUploadAudio}
                      apply={applyTimelineUpdate}
                    />
                  )
                }
              />
            </aside>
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
                <ClipPicker {...picker} />
                <span className="mx-2 h-4 w-px bg-border" />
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
                {compact && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    disabled={!shots.length}
                    aria-label={t("timeline.settings")}
                    aria-pressed={mobile}
                    onClick={() => setMobile(!mobile)}
                  >
                    <SlidersHorizontalIcon />
                  </Button>
                )}
              </div>
            </div>
            <FilmStrip
              loadFrames={framesShown}
              plan={cut}
              selected={selected?.nodeId}
              time={time}
              zoom={zoom}
              locked={locked}
              playing={playing}
              add={<ClipPicker placement="end" {...picker} />}
              output={output}
              peaks={peaks}
              voiceSeconds={voiceSeconds}
              generating={generatingVoices}
              failed={failedVoiceIds}
              music={(waveform) => (
                <MusicPicker
                  label={track}
                  waveform={waveform}
                  pending={musicBusy || isFilmMusicPending(plan.audio)}
                  selected={musicSelected}
                  open={musicOpen}
                  locked={locked}
                  current={current}
                  tracks={tracks}
                  uploading={musicUploading}
                  error={musicUploadError}
                  upload={onUploadAudio ? () => musicInputRef.current?.click() : undefined}
                  onOpenChange={(value) => {
                    if (value) {
                      pause();
                      if (track) {
                        select(null);
                        setMobile(compact);
                        return;
                      }
                    }
                    setMusicOpen(value);
                  }}
                  onSelect={(value) => {
                    changeMusicTrack(value);
                    select(null);
                    setMobile(compact);
                  }}
                />
              )}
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
                if (
                  commit((doc) => updateNodeFlowTimelineShot(doc, nodeId, { trimStart, trimEnd }))
                )
                  pick(
                    nodeId,
                    startOf(shots, nodeId) + (edge === "end" ? trimEnd - trimStart - 0.001 : 0),
                  );
              }}
              onPreview={setTrim}
            />
          </section>
        </>
      )}
    </div>
  );
}

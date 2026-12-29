import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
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
import { type Ref, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { isComposingKey } from "@/lib/ime-keyboard";
import type {
  NodeFlowFilmExportOptions,
  NodeFlowFilmExportProgress,
  NodeFlowFilmExportResult,
} from "@/lib/node-flow-film-export";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelinePlan,
  removeNodeFlowTimelineShot,
  setNodeFlowTimelineCaptions,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import { cn } from "@/lib/utils";
import { NodeFlowEditorHandoff } from "./editor-handoff";
import type { NodeFlowFilmEditorProps } from "./film-editor";
import { clock, filmCut, frameAt, reorder, startOf, type Trim } from "./film-editor-cut";
import { Inspector } from "./film-editor-inspector";
import { ClipPicker, MusicPicker } from "./film-editor-pickers";
import { FilmPreview } from "./film-editor-preview";
import { FilmStrip } from "./film-editor-strip";
import { FilmTransport } from "./film-editor-transport";
import { appendFilmClips, useTimelineData } from "./timeline-data";
import { VoiceoverControl } from "./timeline-voiceover";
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
  /** Locates a shot's node on the canvas. */
  onSelectShot?: (nodeId: string) => void;
  handleRef?: Ref<NodeFlowTimelineHandle>;
  onExportingChange?: (exporting: boolean) => void;
}

export interface NodeFlowTimelineHandle {
  exportFilm: () => void;
  revealExport: () => void;
}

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
  } = props;
  const { t } = useTranslation("nodeFlow");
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
  const [selection, select] = useState<string | null | undefined>(shots[0]?.nodeId);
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
    selection == null ? undefined : (shots.find((s) => s.nodeId === selection) ?? shots[0]);
  const time = Math.min(position, totalSeconds);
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
  const generating = plan.shots.filter(
    (s) => !s.mediaUrl && ["running", "queued", "submitting", "cancelling"].includes(s.status),
  ).length;
  const showFilm = () => {
    select(undefined);
    setMobile(window.matchMedia?.("(max-width: 767px)").matches ?? false);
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
            film={{ sink: onExport, handleRef, onBusy: onExportingChange, pause }}
          />
        )}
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
                onSubtitles={(value) => commit((doc) => setNodeFlowTimelineCaptions(doc, value))}
                musicSelected={musicSelected}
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
              selected={selected?.nodeId}
              time={time}
              zoom={zoom}
              locked={locked}
              playing={playing}
              add={<ClipPicker placement="end" {...picker} />}
              music={
                <MusicPicker
                  label={track}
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
                        setMobile(window.matchMedia?.("(max-width: 767px)").matches ?? false);
                        return;
                      }
                    }
                    setMusicOpen(value);
                  }}
                  onSelect={(value) => {
                    changeMusicTrack(value);
                    select(null);
                    setMobile(window.matchMedia?.("(max-width: 767px)").matches ?? false);
                  }}
                />
              }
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

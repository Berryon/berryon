import type { NodeFlowDocument } from "@repo/shared";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { uploadNodeFlowAudioAsset } from "@/lib/node-flow-audio-upload";
import { buildNodeFlowTimeline } from "@/lib/node-flow-timeline";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { hasOpenRadixOverlay, isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { NodeFlowAudioPanel } from "./audio-panel";
import { NODE_FLOW_FILM_TABS, type NodeFlowFilmTab } from "./chrome-state";
import { NodeFlowConsistency } from "./consistency";
import { FlowIcon, type FlowIconName } from "./flow-icons";
import { isComposingKey } from "./ime-keyboard";
import { NodeFlowStoryboard } from "./storyboard";
import { NodeFlowTimeline, type NodeFlowTimelineHandle } from "./timeline";
import { useVoiceoverChanges } from "./voiceover-changes";
import "./film-dock.css";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

const TAB_LABEL_KEYS: Record<NodeFlowFilmTab, string> = {
  timeline: "timeline.title",
  storyboard: "storyboard.title",
  voiceover: "audio.title",
  consistency: "consistency.title",
};

const TAB_ICONS: Record<NodeFlowFilmTab, FlowIconName> = {
  timeline: "timeline",
  storyboard: "storyboard",
  voiceover: "voiceover",
  consistency: "consistency",
};

/** Thumbnails shown in the collapsed bar; the rest collapse into "+N". */
const BAR_THUMBNAILS = 10;

/** "0:42" / "1:05:09" for the film summary. */
export function formatNodeFlowFilmDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export interface NodeFlowFilmDockProps {
  ownerId: string | null;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  locked: boolean;
  open: boolean;
  tab: NodeFlowFilmTab;
  onToggle: () => void;
  onClose: () => void;
  onSelectTab: (tab: NodeFlowFilmTab) => void;
  /** Selects and centers a shot's node on the canvas. */
  onLocate: (nodeId: string) => void;
  /** Bumped by the top-right Export button: show the timeline's export controls. */
  revealExportRequest: number;
}

/**
 * The bottom "Film" dock. Collapsed, it is one bar summarising the shot list; expanded, it is a
 * drawer whose tabs are four views of the same shots: timeline, storyboard, voiceover and
 * consistency. Every tab stays mounted while the drawer is closed so an export, an upload or a
 * voiceover draft survives switching tabs or collapsing the drawer.
 */
export function NodeFlowFilmDock({
  ownerId,
  document,
  editor,
  locked,
  open,
  tab,
  onToggle,
  onClose,
  onSelectTab,
  onLocate,
  revealExportRequest,
}: NodeFlowFilmDockProps) {
  const { t } = useTranslation("nodeFlow");
  const id = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Partial<Record<NodeFlowFilmTab, HTMLButtonElement | null>>>({});
  const timelineRef = useRef<NodeFlowTimelineHandle>(null);
  const [exporting, setExporting] = useState(false);
  const [revealPending, setRevealPending] = useState(false);
  const exportTrigger = useRef<HTMLElement | null>(null);
  const lastRevealRequest = useRef(revealExportRequest);
  const plan = useMemo(() => buildNodeFlowTimeline(document), [document]);
  const beginVoiceoverChange = useVoiceoverChanges(plan.shots);
  const pending = plan.shots.filter(
    (shot) =>
      !shot.mediaUrl &&
      shot.status !== "running" &&
      shot.status !== "queued" &&
      shot.status !== "submitting" &&
      shot.status !== "cancelling",
  ).length;
  const summary =
    plan.shots.length === 0
      ? t("film.noShots")
      : [
          t("film.shots", { count: plan.shots.length }),
          formatNodeFlowFilmDuration(plan.totalSeconds),
          ...(pending > 0 ? [t("film.notGenerated", { count: pending })] : []),
        ].join(" · ");

  // The top-right Export button lands on the timeline's export controls once they render.
  useEffect(() => {
    if (lastRevealRequest.current === revealExportRequest) return;
    lastRevealRequest.current = revealExportRequest;
    exportTrigger.current =
      toggleRef.current
        ?.closest(".node-flow-canvas")
        ?.querySelector<HTMLElement>("[data-export-trigger]") ?? null;
    setRevealPending(true);
  }, [revealExportRequest]);
  useEffect(() => {
    if (!revealPending || !open || tab !== "timeline") return;
    setRevealPending(false);
    if (plan.shots.length === 0) toggleRef.current?.focus();
    else timelineRef.current?.revealExport();
  }, [open, revealPending, tab, plan.shots.length]);

  const close = () => {
    onClose();
    (exportTrigger.current ?? toggleRef.current)?.focus({ preventScroll: true });
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Escape" ||
      event.repeat ||
      !open ||
      event.defaultPrevented ||
      isComposingKey(event.nativeEvent) ||
      isEditableKeyboardTarget(event.target) ||
      hasOpenRadixOverlay()
    )
      return;
    // Handled here so the canvas does not also clear its selection.
    event.preventDefault();
    close();
  };
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = NODE_FLOW_FILM_TABS.indexOf(tab);
    let next: NodeFlowFilmTab | undefined;
    const count = NODE_FLOW_FILM_TABS.length;
    if (event.key === "ArrowRight") next = NODE_FLOW_FILM_TABS[(index + 1) % count];
    else if (event.key === "ArrowLeft") next = NODE_FLOW_FILM_TABS[(index + count - 1) % count];
    else if (event.key === "Home") next = NODE_FLOW_FILM_TABS[0];
    else if (event.key === "End") next = NODE_FLOW_FILM_TABS[count - 1];
    if (!next) return;
    event.preventDefault();
    onSelectTab(next);
    tabRefs.current[next]?.focus();
  };
  const exportFilm = () => {
    onSelectTab("timeline");
    timelineRef.current?.exportFilm();
    setRevealPending(true);
  };
  const panelId = (value: NodeFlowFilmTab) => `${id}-${value}-panel`;
  const tabId = (value: NodeFlowFilmTab) => `${id}-${value}-tab`;

  return (
    <section
      className="nf-film-dock nodrag nopan nowheel"
      role={open ? "dialog" : undefined}
      data-film-open={open || undefined}
      data-canvas-shortcuts={open ? "off" : undefined}
      aria-label={t("film.title")}
      onKeyDown={handleKeyDown}
    >
      <div className="nf-film-header">
        <button
          ref={toggleRef}
          type="button"
          className="nf-film-toggle"
          data-film-toggle="true"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => {
            exportTrigger.current = null;
            onToggle();
          }}
        >
          <FlowIcon name="film" />
          <span className="nf-film-label">{t("film.title")}</span>
          {!open && <span className="nf-film-summary">{summary}</span>}
          {!open && plan.shots.length > 0 && (
            <span className="nf-film-thumbs" aria-hidden="true">
              {plan.shots.slice(0, BAR_THUMBNAILS).map((shot) => (
                <span key={shot.nodeId} className="nf-film-thumb" data-status={shot.status}>
                  {shot.mediaUrl && (
                    <video
                      src={nodeFlowVideoThumbnailUrl(shot.mediaUrl)}
                      muted
                      preload="metadata"
                      playsInline
                      tabIndex={-1}
                    />
                  )}
                </span>
              ))}
              {plan.shots.length > BAR_THUMBNAILS && (
                <span className="nf-film-thumb-more">+{plan.shots.length - BAR_THUMBNAILS}</span>
              )}
            </span>
          )}
          <FlowIcon name={open ? "chevron-down" : "chevron-up"} />
        </button>
        {open && (
          <>
            <div className="nf-film-tabs" role="tablist" aria-label={t("film.title")}>
              {NODE_FLOW_FILM_TABS.map((value) => (
                <button
                  key={value}
                  ref={(element) => {
                    tabRefs.current[value] = element;
                  }}
                  id={tabId(value)}
                  type="button"
                  role="tab"
                  className="nf-film-tab"
                  data-film-tab={value}
                  aria-selected={tab === value}
                  aria-controls={panelId(value)}
                  tabIndex={tab === value ? 0 : -1}
                  onClick={() => onSelectTab(value)}
                  onKeyDown={handleTabKeyDown}
                >
                  <FlowIcon name={TAB_ICONS[value]} />
                  {t(TAB_LABEL_KEYS[value])}
                </button>
              ))}
            </div>
            <span className="nf-film-summary nf-film-summary-open">{summary}</span>
            <button
              type="button"
              className="nf-film-export"
              data-film-export="true"
              disabled={plan.shots.length === 0 || exporting}
              onClick={exportFilm}
            >
              <FlowIcon name="export" />
              {exporting ? t("timeline.exporting") : t("timeline.export")}
            </button>
          </>
        )}
      </div>
      <div id={`${id}-body`} className="nf-film-body" hidden={!open}>
        {NODE_FLOW_FILM_TABS.map((value) => (
          <div
            key={value}
            id={panelId(value)}
            role="tabpanel"
            aria-labelledby={tabId(value)}
            className="nf-film-panel"
            data-film-panel={value}
            hidden={tab !== value}
          >
            {value === "timeline" && (
              <NodeFlowTimeline
                beginVoiceoverChange={beginVoiceoverChange}
                document={document}
                onChange={(next) => editor.commit(() => next)}
                onCommit={(update) => editor.commit(update)}
                onUploadAudio={(file) => uploadNodeFlowAudioAsset(file)}
                open={open && tab === "timeline"}
                onSelectShot={onLocate}
                handleRef={timelineRef}
                onExportingChange={setExporting}
              />
            )}
            {value === "storyboard" && (
              <NodeFlowStoryboard
                document={document}
                onSelect={onLocate}
                open={open && tab === "storyboard"}
              />
            )}
            {value === "voiceover" && (
              <NodeFlowAudioPanel
                ownerId={ownerId}
                beginVoiceoverChange={beginVoiceoverChange}
                document={document}
                editor={editor}
                locked={locked}
                open={open && tab === "voiceover"}
                onSelectShot={onLocate}
              />
            )}
            {value === "consistency" && (
              <NodeFlowConsistency
                document={document}
                editor={editor}
                locked={locked}
                open={open && tab === "consistency"}
                onSelectShot={onLocate}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
